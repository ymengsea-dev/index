use std::fs;
use std::path::Path;

use serde::Serialize;
use ts_rs::TS;

use crate::infrastructure::filesystem::vault_path::is_markdown_name;
use crate::infrastructure::filesystem::vault_path::{ASSETS_DIR, DATABASE_FILE, NOTE_FILE, VaultPath};
use crate::infrastructure::filesystem::error::VaultError;

/// One folder or note in the sidebar tree.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TreeEntry {
    pub path: VaultPath,
    pub name: String,
    pub kind: TreeEntryKind,
    pub children: Vec<TreeEntry>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum TreeEntryKind {
    Folder,
    Note,
}

/// Lists every folder and note under `root`, folders first, then by name.
/// A folder holding `main.md` is one note; its `assets/` and database folders are not shown.
/// Hidden files, `.vault/` and symbolic links are skipped, and so are folders that hold
/// only other files (`books/`, `attachments/`). An empty folder shows, so new groups can be filled.
pub fn read_tree(root: &Path) -> Result<Vec<TreeEntry>, VaultError> {
    read_folder(root, None)
}

fn read_folder(root: &Path, folder: Option<&VaultPath>) -> Result<Vec<TreeEntry>, VaultError> {
    let folder_path = folder.map_or_else(|| root.to_path_buf(), |folder| folder.to_fs_path(root));
    let folder_label = folder.map_or_else(String::new, ToString::to_string);
    let items =
        fs::read_dir(&folder_path).map_err(VaultError::io("read folder", folder_label.clone()))?;

    let mut entries = Vec::new();
    for item in items {
        let item = item.map_err(VaultError::io("read folder", folder_label.clone()))?;
        // Names that are not valid UTF-8 cannot be shown or addressed, so they are skipped.
        let Ok(name) = item.file_name().into_string() else {
            continue;
        };
        if name.starts_with('.') {
            continue;
        }

        let path = VaultPath::child_of(folder, &name)?;
        let file_type = item
            .file_type()
            .map_err(VaultError::io("read", path.to_string()))?;
        if file_type.is_dir() {
            if let Some(entry) = folder_entry(root, path, name)? {
                entries.push(entry);
            }
        } else if file_type.is_file() && is_markdown_name(&name) {
            entries.push(TreeEntry {
                path,
                name,
                kind: TreeEntryKind::Note,
                children: Vec::new(),
            });
        }
    }

    entries.sort_by(compare_entries);
    Ok(entries)
}

/// A note for a folder with `main.md`, nothing for a database folder or a folder
/// without notes, else a plain folder.
fn folder_entry(
    root: &Path,
    path: VaultPath,
    name: String,
) -> Result<Option<TreeEntry>, VaultError> {
    let folder = path.to_fs_path(root);
    if folder.join(DATABASE_FILE).is_file() {
        return Ok(None);
    }
    let children = read_folder(root, Some(&path))?;
    let is_note = folder.join(NOTE_FILE).is_file();
    // Folders of only files, such as `books/` or `attachments/`, have nothing to open here.
    if children.is_empty() && !is_note && !is_empty_folder(&folder) {
        return Ok(None);
    }
    if !is_note {
        return Ok(Some(TreeEntry {
            path,
            name,
            kind: TreeEntryKind::Folder,
            children,
        }));
    }
    let note_parts = children
        .into_iter()
        .filter(|child| child.name != NOTE_FILE && child.name != ASSETS_DIR)
        .collect();
    Ok(Some(TreeEntry {
        path: path.join(NOTE_FILE)?,
        name,
        kind: TreeEntryKind::Note,
        children: note_parts,
    }))
}

/// The notes inside list and board folders: a database's cards are notes
/// (`Plan/Board/Card/main.md`) that the sidebar tree leaves out, but search and views need.
pub(crate) fn database_note_paths(root: &Path) -> Result<Vec<VaultPath>, VaultError> {
    let mut notes = Vec::new();
    collect_database_notes(root, None, false, &mut notes)?;
    Ok(notes)
}

fn collect_database_notes(
    root: &Path,
    folder: Option<&VaultPath>,
    inside_database: bool,
    notes: &mut Vec<VaultPath>,
) -> Result<(), VaultError> {
    let folder_path = folder.map_or_else(|| root.to_path_buf(), |folder| folder.to_fs_path(root));
    let inside = inside_database || folder_path.join(DATABASE_FILE).is_file();
    let Ok(items) = fs::read_dir(&folder_path) else {
        return Ok(());
    };
    for item in items.filter_map(Result::ok) {
        let Ok(name) = item.file_name().into_string() else {
            continue;
        };
        let is_dir = item.file_type().is_ok_and(|kind| kind.is_dir());
        if name.starts_with('.') || name == ASSETS_DIR || !is_dir {
            continue;
        }
        let path = VaultPath::child_of(folder, &name)?;
        if inside && path.to_fs_path(root).join(NOTE_FILE).is_file() {
            notes.push(path.join(NOTE_FILE)?);
        }
        collect_database_notes(root, Some(&path), inside, notes)?;
    }
    Ok(())
}

/// True when the folder holds nothing but hidden files, such as `.DS_Store`.
fn is_empty_folder(folder: &Path) -> bool {
    let Ok(items) = fs::read_dir(folder) else {
        return false;
    };
    items
        .flatten()
        .all(|item| item.file_name().to_string_lossy().starts_with('.'))
}

fn compare_entries(a: &TreeEntry, b: &TreeEntry) -> std::cmp::Ordering {
    let a_is_note = a.kind == TreeEntryKind::Note;
    let b_is_note = b.kind == TreeEntryKind::Note;
    a_is_note
        .cmp(&b_is_note)
        .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_folders_first_and_skips_hidden_and_other_files() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("Projects/Website")).unwrap();
        fs::create_dir_all(root.join(".vault/trash")).unwrap();
        fs::write(root.join("b.md"), "b").unwrap();
        fs::write(root.join("A.md"), "a").unwrap();
        fs::write(root.join("photo.png"), "").unwrap();
        fs::write(root.join(".hidden.md"), "").unwrap();
        fs::write(root.join("Projects/Website/Plan.md"), "plan").unwrap();

        let tree = read_tree(root).unwrap();

        let names: Vec<&str> = tree.iter().map(|entry| entry.name.as_str()).collect();
        assert_eq!(names, ["Projects", "A.md", "b.md"]);
        let plan = &tree[0].children[0].children[0];
        assert_eq!(plan.path.as_str(), "Projects/Website/Plan.md");
        assert_eq!(plan.kind, TreeEntryKind::Note);
    }

    #[test]
    fn a_note_folder_shows_as_one_note_without_its_assets_or_databases() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("Plan/assets")).unwrap();
        fs::create_dir_all(root.join("Plan/Board")).unwrap();
        fs::create_dir_all(root.join("Plan/Step")).unwrap();
        fs::write(root.join("Plan/main.md"), "").unwrap();
        fs::write(root.join("Plan/Board/database.json"), "{}").unwrap();
        fs::write(root.join("Plan/Step/main.md"), "").unwrap();

        let tree = read_tree(root).unwrap();

        assert_eq!(tree.len(), 1);
        let plan = &tree[0];
        assert_eq!(plan.path.as_str(), "Plan/main.md");
        assert_eq!(plan.name, "Plan");
        assert_eq!(plan.kind, TreeEntryKind::Note);
        let children: Vec<&str> = plan.children.iter().map(|c| c.path.as_str()).collect();
        assert_eq!(children, ["Plan/Step/main.md"]);
    }

    #[test]
    fn board_cards_are_notes_left_out_of_the_tree() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("Plan/Board/Card/assets")).unwrap();
        fs::write(root.join("Plan/main.md"), "").unwrap();
        fs::write(root.join("Plan/Board/database.json"), "{}").unwrap();
        fs::write(root.join("Plan/Board/Card/main.md"), "").unwrap();

        let cards = database_note_paths(root).unwrap();

        let cards: Vec<&str> = cards.iter().map(VaultPath::as_str).collect();
        assert_eq!(cards, ["Plan/Board/Card/main.md"]);
        assert!(read_tree(root).unwrap()[0].children.is_empty());
    }

    #[test]
    fn folders_show_only_when_they_hold_notes() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("attachments")).unwrap();
        fs::write(root.join("attachments/cat.png"), "").unwrap();
        fs::create_dir_all(root.join("books")).unwrap();
        fs::write(root.join("books/Deep Work.pdf"), "").unwrap();

        assert!(read_tree(root).unwrap().is_empty());

        fs::write(root.join("books/Reading list.md"), "").unwrap();
        let tree = read_tree(root).unwrap();
        let names: Vec<&str> = tree.iter().map(|entry| entry.name.as_str()).collect();
        assert_eq!(names, ["books"]);
    }

    #[test]
    fn an_empty_folder_shows_so_notes_can_go_in_it() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("Work/Ideas")).unwrap();
        fs::write(root.join("Work/Ideas/.DS_Store"), "").unwrap();

        let tree = read_tree(root).unwrap();

        assert_eq!(tree[0].name, "Work");
        assert_eq!(tree[0].kind, TreeEntryKind::Folder);
        assert_eq!(tree[0].children[0].path.as_str(), "Work/Ideas");
    }
}
