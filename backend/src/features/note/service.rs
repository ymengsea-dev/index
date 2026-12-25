//! Creating, saving, renaming, moving and deleting notes. Every write goes through `VaultWriter`.

use std::fs;

use crate::features::note::front_matter::{Property, PropertyValue, set_property};
use crate::features::note::keys::ensure_key;
use crate::features::note::trash::{TrashEntry, list_trash, move_to_trash, now_millis, purge_trash_before, remove_from_trash, restore_from_trash};
use crate::infrastructure::filesystem::hash::ContentHash;
use crate::infrastructure::filesystem::vault_path::{NOTE_FILE, VaultPath};
use crate::features::workspace::service::{NoteFile, Vault};
use crate::infrastructure::filesystem::error::VaultError;

const UNTITLED: &str = "Untitled";
const MILLIS_PER_DAY: u64 = 24 * 60 * 60 * 1000;

impl Vault {
    /// Saves an edit from the editor. Adds a `key` on the first real save (V-4).
    /// Saving text that matches the file writes nothing, so untouched notes stay byte for byte.
    pub fn save_note(
        &self,
        path: &VaultPath,
        content: &str,
        expected: &ContentHash,
    ) -> Result<NoteFile, VaultError> {
        let on_disk = self.read_note(path)?;
        if &on_disk.hash != expected {
            return Err(VaultError::ChangedOnDisk(path.to_string()));
        }
        if on_disk.content == content {
            return Ok(on_disk);
        }
        let with_key = ensure_key(content)?;
        self.write_checked(path, &with_key, expected)
    }

    /// Sets one front matter property, changing only that line of the file (V-3).
    pub fn set_note_property(
        &self,
        path: &VaultPath,
        key: &str,
        value: &PropertyValue,
        expected: &ContentHash,
    ) -> Result<NoteFile, VaultError> {
        let note = self.read_note(path)?;
        if &note.hash != expected {
            return Err(VaultError::ChangedOnDisk(path.to_string()));
        }
        let updated = set_property(&note.content, key, value)?;
        self.write_checked(path, &updated, expected)
    }

    /// Writes `content` only if the file on disk still has the `expected` hash.
    pub(crate) fn write_checked(
        &self,
        path: &VaultPath,
        content: &str,
        expected: &ContentHash,
    ) -> Result<NoteFile, VaultError> {
        reject_internal(path)?;
        let target = path.to_fs_path(self.root());
        let on_disk = fs::read(&target).map_err(VaultError::io("save", path.to_string()))?;
        if &ContentHash::of(&on_disk) != expected {
            return Err(VaultError::ChangedOnDisk(path.to_string()));
        }
        let hash = self
            .writer()
            .write(&target, content.as_bytes(), path.as_str())?;
        Ok(NoteFile {
            path: path.clone(),
            content: content.to_string(),
            hash,
        })
    }

    /// Creates an empty note `Untitled/main.md`, `Untitled 2/main.md`, … in `folder` (or the vault root).
    pub fn create_note(&self, folder: Option<&VaultPath>) -> Result<NoteFile, VaultError> {
        self.create_note_with(folder, &[])
    }

    /// Like `create_note`, with `properties` already in its front matter (L-6, B-6).
    /// Such a note gets its key at once, so a board can place it by key.
    pub fn create_note_with(
        &self,
        folder: Option<&VaultPath>,
        properties: &[Property],
    ) -> Result<NoteFile, VaultError> {
        self.create_named_note(folder, UNTITLED, properties, "")
    }

    /// Creates `<name>/main.md` in `folder` ("Name 2" when taken) with `properties` and `body`.
    /// A `key` among the properties is kept; without one the note gets a new key.
    pub fn create_named_note(
        &self,
        folder: Option<&VaultPath>,
        name: &str,
        properties: &[Property],
        body: &str,
    ) -> Result<NoteFile, VaultError> {
        if let Some(folder) = folder {
            reject_internal(folder)?;
        }
        let content = starting_content(properties)? + body;
        let note_folder = self.create_folder(folder, name)?;
        let path = note_folder.join(NOTE_FILE)?;
        let target = path.to_fs_path(self.root());
        let created = self
            .writer()
            .create_new(&target, content.as_bytes(), path.as_str());
        match created {
            Ok(hash) => Ok(NoteFile {
                path,
                content,
                hash,
            }),
            Err(error) => {
                // The folder is new and empty, so removing it loses nothing.
                let _ = fs::remove_dir(note_folder.to_fs_path(self.root()));
                Err(error)
            }
        }
    }

    /// Creates an empty folder named `name` in `parent` (or the vault root).
    /// A taken name gets a number: "Tasks", "Tasks 2", …
    pub fn create_folder(
        &self,
        parent: Option<&VaultPath>,
        name: &str,
    ) -> Result<VaultPath, VaultError> {
        if let Some(parent) = parent {
            reject_internal(parent)?;
        }
        let name = name.trim();
        if name.is_empty() || name.starts_with('.') || name.contains('/') {
            return Err(VaultError::InvalidPath(name.to_string()));
        }
        for number in 1..=1000 {
            let candidate = numbered_name(name, number);
            let path = VaultPath::child_of(parent, &candidate)?;
            // `create_dir` fails on a taken name, so two calls never share a folder.
            match fs::create_dir(path.to_fs_path(self.root()))
                .map_err(VaultError::io("create", path.as_str()))
            {
                Ok(()) => return Ok(path),
                Err(VaultError::AlreadyExists(_)) => continue,
                Err(error) => return Err(error),
            }
        }
        Err(VaultError::AlreadyExists(name.to_string()))
    }

    /// Renames a note or folder in place. A note folder is renamed as a whole;
    /// a loose note keeps its `.md` extension.
    pub fn rename(&self, path: &VaultPath, new_name: &str) -> Result<VaultPath, VaultError> {
        let root = path.note_root();
        let name = clean_new_name(&root, new_name)?;
        let target = VaultPath::child_of(root.parent().as_ref(), &name)?;
        let moved = self.move_path(&root, &target)?;
        with_note_file(path, moved)
    }

    /// Moves a note or folder into `folder`, or to the vault root when `folder` is `None`.
    pub fn move_into(
        &self,
        path: &VaultPath,
        folder: Option<&VaultPath>,
    ) -> Result<VaultPath, VaultError> {
        let root = path.note_root();
        if let Some(folder) = folder {
            let inside_itself = folder == &root || folder.as_str().starts_with(&format!("{root}/"));
            if inside_itself {
                return Err(VaultError::InvalidPath(folder.to_string()));
            }
        }
        let target = VaultPath::child_of(folder, root.file_name())?;
        let moved = self.move_path(&root, &target)?;
        with_note_file(path, moved)
    }

    /// Moves a note (its whole folder) or a folder into `.vault/trash`, where it can be restored.
    pub fn delete(&self, path: &VaultPath) -> Result<TrashEntry, VaultError> {
        let root = path.note_root();
        reject_internal(&root)?;
        move_to_trash(self.root(), &root)
    }

    pub fn trash(&self) -> Result<Vec<TrashEntry>, VaultError> {
        list_trash(self.root())
    }

    pub fn restore(&self, trash_id: &str) -> Result<VaultPath, VaultError> {
        restore_from_trash(self.root(), trash_id)
    }

    /// Removes one archived item for good (Settings → Archive → Delete).
    pub fn remove_archived(&self, trash_id: &str) -> Result<(), VaultError> {
        remove_from_trash(self.root(), trash_id)
    }

    /// Deletes a note for good. It goes through the archive first, so the same checks apply.
    pub fn delete_forever(&self, path: &VaultPath) -> Result<(), VaultError> {
        let entry = self.delete(path)?;
        remove_from_trash(self.root(), &entry.id)
    }

    /// Removes archived items older than `keep_days` for good. Returns how many went.
    pub fn purge_archive(&self, keep_days: u32) -> Result<usize, VaultError> {
        let keep_ms = u64::from(keep_days) * MILLIS_PER_DAY;
        let cutoff = now_millis().saturating_sub(keep_ms);
        purge_trash_before(self.root(), cutoff)
    }

    fn move_path(&self, from: &VaultPath, to: &VaultPath) -> Result<VaultPath, VaultError> {
        reject_internal(from)?;
        reject_internal(to)?;
        if from == to {
            return Ok(to.clone());
        }
        // A stale request (the item already moved) says so, rather than blaming the new name.
        if from.to_fs_path(self.root()).symlink_metadata().is_err() {
            return Err(VaultError::NotFound(from.to_string()));
        }
        let target = to.to_fs_path(self.root());
        // macOS ignores case, so "plan.md" -> "Plan.md" finds itself; that rename is allowed.
        let only_case_changes = from.as_str().eq_ignore_ascii_case(to.as_str());
        if target.symlink_metadata().is_ok() && !only_case_changes {
            return Err(VaultError::AlreadyExists(to.to_string()));
        }
        fs::rename(from.to_fs_path(self.root()), &target)
            .map_err(VaultError::io("move", from.to_string()))?;
        Ok(to.clone())
    }
}

/// Front matter holding `properties` and a key, or nothing at all when there are none.
fn starting_content(properties: &[Property]) -> Result<String, VaultError> {
    if properties.is_empty() {
        return Ok(String::new());
    }
    let mut content = String::new();
    for property in properties {
        content = set_property(&content, &property.key, &property.value)?;
    }
    ensure_key(&content)
}

/// The note's new path after its folder moved to `moved`: `moved/main.md` for a note folder.
fn with_note_file(original: &VaultPath, moved: VaultPath) -> Result<VaultPath, VaultError> {
    if original.is_note_file() {
        return moved.join(NOTE_FILE);
    }
    Ok(moved)
}

/// "Tasks" for the first try, then "Tasks 2", "Tasks 3", …
fn numbered_name(name: &str, number: u32) -> String {
    if number == 1 {
        name.to_string()
    } else {
        format!("{name} {number}")
    }
}

/// Trims the name, rejects hidden or nested names, and keeps `.md` on notes.
fn clean_new_name(path: &VaultPath, new_name: &str) -> Result<String, VaultError> {
    let name = new_name.trim();
    if name.is_empty() || name.starts_with('.') || name.contains('/') {
        return Err(VaultError::InvalidPath(new_name.to_string()));
    }
    let needs_extension = path.is_markdown() && !name.to_lowercase().ends_with(".md");
    Ok(if needs_extension {
        format!("{name}.md")
    } else {
        name.to_string()
    })
}

fn reject_internal(path: &VaultPath) -> Result<(), VaultError> {
    if path.is_internal() {
        return Err(VaultError::InvalidPath(path.to_string()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vault_with(files: &[(&str, &str)]) -> (tempfile::TempDir, Vault) {
        let dir = tempfile::tempdir().unwrap();
        for (path, content) in files {
            let full = dir.path().join(path);
            fs::create_dir_all(full.parent().unwrap()).unwrap();
            fs::write(full, content).unwrap();
        }
        let vault = Vault::open(dir.path()).unwrap();
        (dir, vault)
    }

    fn path(raw: &str) -> VaultPath {
        VaultPath::parse(raw).unwrap()
    }

    #[test]
    fn a_note_created_with_properties_has_them_and_a_key() {
        let (_dir, vault) = vault_with(&[("Projects/Other.md", "")]);
        let status = Property {
            key: "status".to_string(),
            value: PropertyValue::Text("doing".to_string()),
        };
        let note = vault
            .create_note_with(Some(&path("Projects")), &[status])
            .unwrap();
        assert_eq!(note.path, path("Projects/Untitled/main.md"));
        assert!(note.content.starts_with("---\nstatus: doing\nkey: "));
        assert_eq!(vault.read_note(&note.path).unwrap().content, note.content);
    }

    #[test]
    fn a_new_folder_gets_a_number_when_its_name_is_taken() {
        let (dir, vault) = vault_with(&[("Projects/Plan board/Old.md", "")]);
        let projects = path("Projects");

        let created = vault.create_folder(Some(&projects), "Plan board").unwrap();

        assert_eq!(created, path("Projects/Plan board 2"));
        assert!(dir.path().join("Projects/Plan board 2").is_dir());
        assert!(vault.create_folder(None, "../out").is_err());
        assert!(vault.create_folder(None, ".vault").is_err());
    }

    #[test]
    fn save_writes_when_the_file_is_unchanged() {
        let (dir, vault) = vault_with(&[("Note.md", "old")]);
        let note = vault.read_note(&path("Note.md")).unwrap();

        vault.save_note(&note.path, "new", &note.hash).unwrap();

        let saved = fs::read_to_string(dir.path().join("Note.md")).unwrap();
        assert!(saved.ends_with("\n---\nnew"), "{saved}");
    }

    #[test]
    fn save_refuses_when_the_file_changed_on_disk() {
        let (dir, vault) = vault_with(&[("Note.md", "old")]);
        let note = vault.read_note(&path("Note.md")).unwrap();
        fs::write(dir.path().join("Note.md"), "edited elsewhere").unwrap();

        let result = vault.save_note(&note.path, "mine", &note.hash);

        assert!(matches!(result, Err(VaultError::ChangedOnDisk(_))));
        assert_eq!(
            fs::read_to_string(dir.path().join("Note.md")).unwrap(),
            "edited elsewhere"
        );
    }

    #[test]
    fn new_notes_get_numbered_names() {
        let (_dir, vault) = vault_with(&[("Untitled/main.md", "taken")]);
        let note = vault.create_note(None).unwrap();
        assert_eq!(note.path.as_str(), "Untitled 2/main.md");
    }

    #[test]
    fn a_note_folder_is_renamed_moved_and_deleted_as_a_whole() {
        let (dir, vault) = vault_with(&[
            ("Plan/main.md", "plan"),
            ("Plan/assets/cat.png", "png"),
            ("Projects/Other.md", ""),
        ]);

        let renamed = vault.rename(&path("Plan/main.md"), "Roadmap").unwrap();
        assert_eq!(renamed.as_str(), "Roadmap/main.md");
        assert!(dir.path().join("Roadmap/assets/cat.png").is_file());

        let moved = vault.move_into(&renamed, Some(&path("Projects"))).unwrap();
        assert_eq!(moved.as_str(), "Projects/Roadmap/main.md");
        assert!(
            vault
                .move_into(&moved, Some(&path("Projects/Roadmap")))
                .is_err()
        );

        let entry = vault.delete(&moved).unwrap();
        assert!(!dir.path().join("Projects/Roadmap").exists());
        let restored = vault.restore(&entry.id).unwrap();
        assert_eq!(restored.as_str(), "Projects/Roadmap");
        assert!(dir.path().join("Projects/Roadmap/assets/cat.png").is_file());
    }

    #[test]
    fn rename_keeps_the_extension_and_refuses_to_overwrite() {
        let (_dir, vault) = vault_with(&[("a.md", "a"), ("b.md", "b")]);
        assert_eq!(
            vault.rename(&path("a.md"), "Plan").unwrap().as_str(),
            "Plan.md"
        );
        assert!(matches!(
            vault.rename(&path("Plan.md"), "b"),
            Err(VaultError::AlreadyExists(_))
        ));
    }

    #[test]
    fn a_second_rename_of_the_same_note_says_not_found() {
        let (_dir, vault) = vault_with(&[("Untitled/main.md", "a")]);
        vault.rename(&path("Untitled/main.md"), "Ideas").unwrap();
        assert!(matches!(
            vault.rename(&path("Untitled/main.md"), "Ideas"),
            Err(VaultError::NotFound(_))
        ));
    }

    #[test]
    fn rename_can_change_only_the_case() {
        let (_dir, vault) = vault_with(&[("plan.md", "a")]);
        assert_eq!(
            vault.rename(&path("plan.md"), "Plan").unwrap().as_str(),
            "Plan.md"
        );
    }

    #[test]
    fn move_into_a_folder_and_never_into_itself() {
        let (_dir, vault) = vault_with(&[("Note.md", "n"), ("Projects/Web/Plan.md", "p")]);
        let moved = vault
            .move_into(&path("Note.md"), Some(&path("Projects")))
            .unwrap();
        assert_eq!(moved.as_str(), "Projects/Note.md");
        assert!(
            vault
                .move_into(&path("Projects"), Some(&path("Projects/Web")))
                .is_err()
        );
    }

    #[test]
    fn delete_then_restore_gives_back_the_same_bytes_in_the_same_place() {
        let (dir, vault) = vault_with(&[("Inbox/Note.md", "keep these bytes\r\n")]);

        let entry = vault.delete(&path("Inbox/Note.md")).unwrap();
        assert!(!dir.path().join("Inbox/Note.md").exists());
        assert_eq!(vault.trash().unwrap(), vec![entry.clone()]);

        let restored = vault.restore(&entry.id).unwrap();
        assert_eq!(restored.as_str(), "Inbox/Note.md");
        assert_eq!(
            fs::read_to_string(dir.path().join("Inbox/Note.md")).unwrap(),
            "keep these bytes\r\n"
        );
        assert!(vault.trash().unwrap().is_empty());
    }

    #[test]
    fn restore_refuses_when_the_place_is_taken() {
        let (dir, vault) = vault_with(&[("Note.md", "old")]);
        let entry = vault.delete(&path("Note.md")).unwrap();
        fs::write(dir.path().join("Note.md"), "new").unwrap();

        assert!(matches!(
            vault.restore(&entry.id),
            Err(VaultError::AlreadyExists(_))
        ));
    }

    #[test]
    fn the_vault_folder_itself_is_off_limits() {
        let (_dir, vault) = vault_with(&[("Note.md", "n")]);
        assert!(vault.delete(&path(".vault")).is_err());
        assert!(
            vault
                .move_into(&path("Note.md"), Some(&path(".vault")))
                .is_err()
        );
    }
}
