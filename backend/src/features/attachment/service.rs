//! Images added to notes (E-4 `/Image`): copied into the note's `assets/`, never replacing a file.

use std::fs;
use std::path::Path;

use crate::infrastructure::filesystem::vault_path::{ASSETS_DIR, VaultPath};
use crate::features::workspace::service::Vault;
use crate::infrastructure::filesystem::error::VaultError;

/// Images added to a loose `.md` note (one not in its own folder) are copied here.
pub const ATTACHMENTS_DIR: &str = "attachments";
/// The image types the picker offers and the editor previews.
pub const IMAGE_EXTENSIONS: [&str; 5] = ["png", "jpg", "jpeg", "gif", "webp"];
const MAX_COPY_NUMBER: u32 = 1000;

impl Vault {
    /// Copies an image into `Plan/assets/` for the note `Plan/main.md`, or into the root
    /// `attachments/` for a loose note. A name already taken gets a number: "cat 2.png".
    pub fn add_attachment(&self, note: &VaultPath, source: &Path) -> Result<VaultPath, VaultError> {
        let label = source.display().to_string();
        let name = source
            .file_name()
            .and_then(|name| name.to_str())
            .filter(|name| is_image_name(name))
            .ok_or_else(|| VaultError::NotAnImage(label.clone()))?;
        let bytes = fs::read(source).map_err(VaultError::io("add", label))?;

        let folder = attachments_folder(note)?;
        fs::create_dir_all(folder.to_fs_path(self.root()))
            .map_err(VaultError::io("create", folder.as_str()))?;
        for number in 1..=MAX_COPY_NUMBER {
            let path = folder.join(&numbered_name(name, number))?;
            let created =
                self.writer()
                    .create_new(&path.to_fs_path(self.root()), &bytes, path.as_str());
            match created {
                Ok(_) => return Ok(path),
                Err(VaultError::AlreadyExists(_)) => continue,
                Err(error) => return Err(error),
            }
        }
        Err(VaultError::AlreadyExists(format!("{folder}/{name}")))
    }
}

fn attachments_folder(note: &VaultPath) -> Result<VaultPath, VaultError> {
    if note.is_note_file() {
        return note.note_root().join(ASSETS_DIR);
    }
    VaultPath::parse(ATTACHMENTS_DIR)
}

fn is_image_name(name: &str) -> bool {
    let Some((stem, extension)) = name.rsplit_once('.') else {
        return false;
    };
    let extension = extension.to_ascii_lowercase();
    !stem.is_empty() && !name.starts_with('.') && IMAGE_EXTENSIONS.contains(&extension.as_str())
}

/// "cat.png" for the first try, then "cat 2.png", "cat 3.png", …
fn numbered_name(name: &str, number: u32) -> String {
    if number == 1 {
        return name.to_string();
    }
    match name.rsplit_once('.') {
        Some((stem, extension)) => format!("{stem} {number}.{extension}"),
        None => format!("{name} {number}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_image_is_copied_into_the_notes_assets_without_replacing_one() {
        let vault_dir = tempfile::tempdir().unwrap();
        let source_dir = tempfile::tempdir().unwrap();
        let source = source_dir.path().join("cat.png");
        fs::write(&source, b"png bytes").unwrap();
        let vault = Vault::open(vault_dir.path()).unwrap();

        let note = VaultPath::parse("Plan/main.md").unwrap();
        let first = vault.add_attachment(&note, &source).unwrap();
        let second = vault.add_attachment(&note, &source).unwrap();

        assert_eq!(first.as_str(), "Plan/assets/cat.png");
        assert_eq!(second.as_str(), "Plan/assets/cat 2.png");
        let loose = VaultPath::parse("Old.md").unwrap();
        let third = vault.add_attachment(&loose, &source).unwrap();
        assert_eq!(third.as_str(), "attachments/cat.png");
        let copied = fs::read(first.to_fs_path(vault_dir.path())).unwrap();
        assert_eq!(copied, b"png bytes");
    }

    #[test]
    fn a_file_that_is_not_an_image_is_refused() {
        let vault_dir = tempfile::tempdir().unwrap();
        let source_dir = tempfile::tempdir().unwrap();
        let source = source_dir.path().join("notes.txt");
        fs::write(&source, b"text").unwrap();
        let vault = Vault::open(vault_dir.path()).unwrap();

        let note = VaultPath::parse("Plan/main.md").unwrap();
        let result = vault.add_attachment(&note, &source);

        assert!(matches!(result, Err(VaultError::NotAnImage(_))));
    }
}
