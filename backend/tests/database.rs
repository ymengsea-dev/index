//! Lists and boards inside a note: settings in `database.json`, every card a note beside it (L-11).

// Test helpers may panic: a failed setup should stop the test.
#![allow(clippy::unwrap_used, clippy::panic)]

use std::fs;

use app::features::workspace::service::Vault;
use app::infrastructure::filesystem::vault_path::VaultPath;
use app::infrastructure::search_index::index::NoteIndex;
use app::features::database::query::engine::{ViewContent, ViewData, ViewRow};
use app::features::database::error::ViewError;
use app::features::database::storage::definition::ViewKind;
use app::features::database::inline::create_inline_view;
use app::features::database::storage::migrate::migrate_database;
use app::features::database::service::{move_card, new_note_in_view, open_view, remove_board_column, rename_board_column};

const BOARD: &str = "Plan/Board/database.json";

fn vault_with_board() -> (tempfile::TempDir, Vault, NoteIndex) {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("Plan")).unwrap();
    fs::write(dir.path().join("Plan/main.md"), "# Plan\n").unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    let note = VaultPath::parse("Plan/main.md").unwrap();
    create_inline_view(&vault, &note, ViewKind::Board).unwrap();
    let index = NoteIndex::open(&vault).unwrap();
    (dir, vault, index)
}

/// Adds a card to `column` and brings the index up to date, as the app's indexer does.
fn add_card(vault: &Vault, index: &NoteIndex, column: &str) -> ViewRow {
    let note = new_note_in_view(vault, index, BOARD, Some(column)).unwrap();
    let data = reopen(vault, index);
    cards_in(&data, column)
        .into_iter()
        .find(|card| card.path == note.path.as_str())
        .unwrap()
}

fn reopen(vault: &Vault, index: &NoteIndex) -> ViewData {
    index.sync(vault, |_| {}).unwrap();
    open_view(vault, index, BOARD).unwrap()
}

fn cards_in(data: &ViewData, column: &str) -> Vec<ViewRow> {
    let ViewContent::Board { columns } = &data.content else {
        panic!("not a board");
    };
    columns
        .iter()
        .find(|c| c.value == column)
        .map(|c| c.cards.clone())
        .unwrap_or_default()
}

#[test]
fn a_card_is_a_note_in_the_board_folder() {
    let (dir, vault, index) = vault_with_board();

    let card = add_card(&vault, &index, "Doing");

    assert_eq!(card.path, "Plan/Board/Untitled/main.md");
    let text = fs::read_to_string(dir.path().join(&card.path)).unwrap();
    assert!(text.contains("status: Doing"), "{text}");
    // Cards stay out of the sidebar; the board shows them.
    assert!(vault.tree().unwrap()[0].children.is_empty());
}

#[test]
fn cards_move_and_columns_rename_and_go() {
    let (_dir, vault, index) = vault_with_board();
    let first = add_card(&vault, &index, "To do");
    add_card(&vault, &index, "To do");
    let path = VaultPath::parse(&first.path).unwrap();

    let order = vec![first.key.clone()];
    move_card(&vault, &index, BOARD, &path, &first.hash, "Done", order).unwrap();
    let data = reopen(&vault, &index);
    assert_eq!(cards_in(&data, "Done")[0].key, first.key);

    rename_board_column(&vault, &index, BOARD, "To do", "Later").unwrap();
    let data = reopen(&vault, &index);
    assert_eq!(cards_in(&data, "Later").len(), 1);

    remove_board_column(&vault, &index, BOARD, "Later").unwrap();
    let data = reopen(&vault, &index);
    assert_eq!(data.definition.board.columns, ["Doing", "Done"]);
    assert_eq!(cards_in(&data, "").len(), 1);
}

#[test]
fn a_card_can_hold_its_own_board() {
    let (_dir, vault, index) = vault_with_board();
    let card = add_card(&vault, &index, "To do");
    let card_path = VaultPath::parse(&card.path).unwrap();

    let folder = create_inline_view(&vault, &card_path, ViewKind::Board).unwrap();
    let inner = format!("Plan/Board/Untitled/{folder}/database.json");
    let note = new_note_in_view(&vault, &index, &inner, Some("Doing")).unwrap();
    index.sync(&vault, |_| {}).unwrap();

    let inner_data = open_view(&vault, &index, &inner).unwrap();
    assert_eq!(cards_in(&inner_data, "Doing")[0].path, note.path.as_str());
    // The outer board shows only its own cards.
    assert_eq!(reopen(&vault, &index).total, 1);
}

#[test]
fn version_one_rows_become_notes_once_with_a_backup() {
    let (dir, vault, index) = vault_with_board();
    let path = dir.path().join(BOARD);
    let old = r#"{
  "schemaVersion": 1,
  "name": "Board",
  "type": "board",
  "board": { "groupBy": "status", "columns": ["To do"], "cardOrder": { "To do": ["K1"] } },
  "rows": [{ "key": "K1", "title": "Ship it", "properties": { "status": "To do" }, "body": "Notes\n" }]
}
"#;
    fs::write(&path, old).unwrap();
    let file = VaultPath::parse(BOARD).unwrap();

    assert!(migrate_database(&vault, &file).unwrap());
    assert!(!migrate_database(&vault, &file).unwrap());

    let note = fs::read_to_string(dir.path().join("Plan/Board/Ship it/main.md")).unwrap();
    assert!(
        note.contains("key: K1") && note.contains("status: To do"),
        "{note}"
    );
    assert!(note.ends_with("Notes\n"));
    let saved = fs::read_to_string(&path).unwrap();
    assert!(
        saved.contains("\"schemaVersion\": 2") && !saved.contains("\"rows\""),
        "{saved}"
    );
    assert!(dir.path().join("Plan/Board/.database.v1.json").is_file());
    let data = reopen(&vault, &index);
    assert_eq!(cards_in(&data, "To do")[0].title, "Ship it");
}

#[test]
fn unknown_keys_survive_a_save_and_a_newer_file_is_not_changed() {
    let (dir, vault, index) = vault_with_board();
    let path = dir.path().join(BOARD);
    let text = fs::read_to_string(&path).unwrap();
    fs::write(&path, text.replacen('{', "{\n  \"mine\": 1,", 1)).unwrap();

    rename_board_column(&vault, &index, BOARD, "Done", "Shipped").unwrap();
    let saved = fs::read_to_string(&path).unwrap();
    assert!(saved.starts_with("{\n  \"schemaVersion\": 2,"), "{saved}");
    assert!(saved.contains("\"mine\": 1"));

    let newer = saved.replacen("\"schemaVersion\": 2", "\"schemaVersion\": 9", 1);
    fs::write(&path, newer).unwrap();
    assert!(matches!(
        rename_board_column(&vault, &index, BOARD, "Shipped", "Done"),
        Err(ViewError::NewerDatabase(_))
    ));
}
