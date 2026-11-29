//! Lists and boards inside a note: every row lives in one `database.json` (L-11).

// Test helpers may panic: a failed setup should stop the test.
#![allow(clippy::unwrap_used, clippy::panic)]

use std::fs;

use vault_core::{PropertyValue, Vault, VaultError, VaultPath};
use vault_views::{
    ViewContent, ViewData, ViewError, ViewKind, ViewRow, add_row, create_inline_view, delete_row,
    move_row_card, open_database, rename_database_column, set_cell, set_row_title,
};

fn vault_with_board() -> (tempfile::TempDir, Vault, VaultPath) {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("Plan")).unwrap();
    fs::write(dir.path().join("Plan/main.md"), "# Plan\n").unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    let note = VaultPath::parse("Plan/main.md").unwrap();
    create_inline_view(&vault, &note, ViewKind::Board).unwrap();
    let file = VaultPath::parse("Plan/Board/database.json").unwrap();
    (dir, vault, file)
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

fn text(value: &str) -> PropertyValue {
    PropertyValue::Text(value.to_string())
}

#[test]
fn a_hundred_rows_are_one_file() {
    let (dir, vault, file) = vault_with_board();
    for _ in 0..100 {
        add_row(&vault, &file, Some("To do")).unwrap();
    }

    let data = open_database(&vault, &file).unwrap();
    assert_eq!(data.total, 100);
    assert_eq!(cards_in(&data, "To do").len(), 100);
    let files: Vec<_> = fs::read_dir(dir.path().join("Plan/Board"))
        .unwrap()
        .collect();
    assert_eq!(files.len(), 1);
}

#[test]
fn cells_and_titles_are_edited_and_rows_deleted() {
    let (_dir, vault, file) = vault_with_board();
    let data = add_row(&vault, &file, Some("Doing")).unwrap();
    let row = cards_in(&data, "Doing")[0].clone();

    let data = set_row_title(&vault, &file, &row.key, &row.hash, "Fix login").unwrap();
    let row = cards_in(&data, "Doing")[0].clone();
    assert_eq!(row.title, "Fix login");
    let data = set_cell(
        &vault,
        &file,
        &row.key,
        &row.hash,
        "due",
        &text("2026-12-01"),
    )
    .unwrap();
    let row = cards_in(&data, "Doing")[0].clone();
    assert_eq!(row.properties.get("due"), Some(&text("2026-12-01")));

    let data = delete_row(&vault, &file, &row.key).unwrap();
    assert_eq!(data.total, 0);
}

#[test]
fn a_stale_row_is_never_overwritten() {
    let (_dir, vault, file) = vault_with_board();
    let data = add_row(&vault, &file, Some("Doing")).unwrap();
    let stale = cards_in(&data, "Doing")[0].clone();
    set_row_title(&vault, &file, &stale.key, &stale.hash, "Theirs").unwrap();

    let result = set_row_title(&vault, &file, &stale.key, &stale.hash, "Mine");

    assert!(matches!(
        result,
        Err(ViewError::Vault(VaultError::ChangedOnDisk(_)))
    ));
}

#[test]
fn cards_move_and_columns_rename_in_one_write() {
    let (_dir, vault, file) = vault_with_board();
    add_row(&vault, &file, Some("To do")).unwrap();
    let data = add_row(&vault, &file, Some("To do")).unwrap();
    let first = cards_in(&data, "To do")[0].clone();

    let data = move_row_card(&vault, &file, &first.key, "Done", vec![first.key.clone()]).unwrap();
    assert_eq!(cards_in(&data, "Done")[0].key, first.key);
    assert_eq!(cards_in(&data, "To do").len(), 1);

    let data = rename_database_column(&vault, &file, "To do", "Later").unwrap();
    assert_eq!(cards_in(&data, "Later").len(), 1);
    assert!(cards_in(&data, "To do").is_empty());
}

#[test]
fn unknown_keys_survive_a_save_and_a_newer_file_is_not_changed() {
    let (dir, vault, file) = vault_with_board();
    let path = dir.path().join("Plan/Board/database.json");
    let text = fs::read_to_string(&path).unwrap();
    let text = text.replacen('{', "{\n  \"mine\": 1,", 1);
    fs::write(&path, text).unwrap();

    add_row(&vault, &file, None).unwrap();
    let saved = fs::read_to_string(&path).unwrap();
    assert!(saved.starts_with("{\n  \"schemaVersion\": 1,"), "{saved}");
    assert!(saved.contains("\"mine\": 1"));

    let newer = saved.replacen("\"schemaVersion\": 1", "\"schemaVersion\": 9", 1);
    fs::write(&path, newer).unwrap();
    assert!(matches!(
        add_row(&vault, &file, None),
        Err(ViewError::NewerDatabase(_))
    ));
}
