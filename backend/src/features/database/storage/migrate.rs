//! Version 1 kept every row in `database.json`. Version 2 makes each row a note in the
//! database folder, so a card can hold a full page. The move runs once, on open, after a
//! copy of the old file is kept beside it.

use std::fs;

use crate::features::note::keys::KEY_PROPERTY;
use crate::features::note::front_matter::{Property, PropertyValue};
use crate::features::workspace::service::Vault;
use crate::infrastructure::filesystem::vault_path::VaultPath;

use crate::features::database::storage::cells::cell_value;
use crate::features::database::storage::database_file::{DATABASE_SCHEMA_VERSION, LegacyRow, load_database, save_database};
use crate::features::database::error::ViewError;

const BACKUP_FILE: &str = ".database.v1.json";
const UNTITLED: &str = "Untitled";

/// Turns the rows of a version 1 `file` into notes and saves it as version 2.
/// Returns true when anything moved, so the caller can refresh the index.
pub fn migrate_database(vault: &Vault, file: &VaultPath) -> Result<bool, ViewError> {
    let mut database = load_database(vault, file)?;
    if database.version() >= DATABASE_SCHEMA_VERSION {
        return Ok(false);
    }
    let folder = file
        .parent()
        .ok_or_else(|| ViewError::NotFound(file.to_string()))?;
    keep_backup(vault, file, &folder)?;

    for row in database.legacy_rows()? {
        let properties = row_properties(&row);
        vault.create_named_note(
            Some(&folder),
            &note_name(&row.title),
            &properties,
            &row.body,
        )?;
    }
    database.forget_rows();
    save_database(vault, &database)?;
    Ok(true)
}

/// Copies the old file to `.database.v1.json`, so nothing is lost if the move goes wrong.
fn keep_backup(vault: &Vault, file: &VaultPath, folder: &VaultPath) -> Result<(), ViewError> {
    let backup = folder.join(BACKUP_FILE)?;
    let backup_path = backup.to_fs_path(vault.root());
    if backup_path.exists() {
        return Ok(());
    }
    fs::copy(file.to_fs_path(vault.root()), &backup_path)
        .map_err(|error| ViewError::BrokenDatabase(file.to_string(), error.to_string()))?;
    Ok(())
}

/// The row's key, so card order still finds it, then its cells.
fn row_properties(row: &LegacyRow) -> Vec<Property> {
    let mut properties = vec![Property {
        key: KEY_PROPERTY.to_string(),
        value: PropertyValue::Text(row.key.clone()),
    }];
    for (name, json) in &row.properties {
        if let Some(value) = cell_value(json) {
            properties.push(Property {
                key: name.clone(),
                value,
            });
        }
    }
    properties
}

/// A folder name from a row title: no slashes, no leading dot, never empty.
fn note_name(title: &str) -> String {
    let name = title.replace('/', "-");
    let name = name.trim().trim_start_matches('.').trim();
    if name.is_empty() {
        UNTITLED.to_string()
    } else {
        name.to_string()
    }
}
