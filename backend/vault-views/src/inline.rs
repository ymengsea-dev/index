//! Views that live inside a note, made by `/List view` and `/Board view` in the editor.
//! Each one gets a folder inside the note's folder holding one `database.json` with all its rows.

use vault_core::{DATABASE_FILE, Vault, VaultPath};

use crate::database::file::create_database;
use crate::files::store::blank_view;
use crate::{PropertyType, ViewError, ViewKind, ViewSource};

/// A new board groups by this property, with these columns, so it is usable at once.
const BOARD_PROPERTY: &str = "status";
const BOARD_COLUMNS: [&str; 3] = ["To do", "Doing", "Done"];

/// Creates `Plan/Board/database.json` for the note `Plan/main.md` ("Board 2" when taken).
/// Returns the folder's name: the note's ```` ```view ```` block holds only that, so
/// renaming or moving the note never breaks the link.
pub fn create_inline_view(
    vault: &Vault,
    note: &VaultPath,
    kind: ViewKind,
) -> Result<String, ViewError> {
    let label = match kind {
        ViewKind::List => "List",
        ViewKind::Board => "Board",
    };
    let folder = vault.create_folder(database_parent(note).as_ref(), label)?;
    let file = folder.join(DATABASE_FILE)?;
    let source = ViewSource::Database { file: file.clone() };
    let mut definition = blank_view(folder.file_name(), kind, source)?;
    definition.id = file.to_string();
    if kind == ViewKind::Board {
        definition.board.group_by = Some(BOARD_PROPERTY.to_string());
        definition.board.columns = BOARD_COLUMNS.map(String::from).to_vec();
        definition
            .property_types
            .insert(BOARD_PROPERTY.to_string(), PropertyType::Select);
    }
    create_database(vault, &file, &definition)?;
    Ok(folder.file_name().to_string())
}

/// The note's own folder for `Plan/main.md`; the folder next to a loose `Plan.md`.
fn database_parent(note: &VaultPath) -> Option<VaultPath> {
    if note.is_note_file() {
        return Some(note.note_root());
    }
    note.parent()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::rows::open_database;

    fn vault_with_note(note: &str) -> (tempfile::TempDir, Vault) {
        let dir = tempfile::tempdir().unwrap();
        let full = dir.path().join(note);
        std::fs::create_dir_all(full.parent().unwrap()).unwrap();
        std::fs::write(full, "").unwrap();
        let vault = Vault::open(dir.path()).unwrap();
        (dir, vault)
    }

    #[test]
    fn a_list_gets_one_database_file_inside_the_note_folder() {
        let (dir, vault) = vault_with_note("Projects/Plan/main.md");
        let note = VaultPath::parse("Projects/Plan/main.md").unwrap();

        let folder = create_inline_view(&vault, &note, ViewKind::List).unwrap();

        assert_eq!(folder, "List");
        assert!(
            dir.path()
                .join("Projects/Plan/List/database.json")
                .is_file()
        );
        let file = VaultPath::parse("Projects/Plan/List/database.json").unwrap();
        let data = open_database(&vault, &file).unwrap();
        assert_eq!(data.definition.name, "List");
        assert_eq!(data.definition.source, ViewSource::Database { file });
        assert_eq!(data.total, 0);
    }

    #[test]
    fn a_board_starts_with_status_columns() {
        let (_dir, vault) = vault_with_note("Plan/main.md");
        let note = VaultPath::parse("Plan/main.md").unwrap();

        let first = create_inline_view(&vault, &note, ViewKind::Board).unwrap();
        let second = create_inline_view(&vault, &note, ViewKind::Board).unwrap();

        assert_eq!(first, "Board");
        assert_eq!(second, "Board 2");
        let file = VaultPath::parse("Plan/Board/database.json").unwrap();
        let data = open_database(&vault, &file).unwrap();
        assert_eq!(data.definition.board.group_by.as_deref(), Some("status"));
        assert_eq!(data.definition.board.columns, ["To do", "Doing", "Done"]);
    }
}
