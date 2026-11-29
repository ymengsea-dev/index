//! Changes made to a database from its list or board: new, edited and deleted rows,
//! moved cards, renamed columns and new settings. Each one is a single write of the file
//! and returns the view run again, so the UI never shows stale rows.

use vault_core::{ContentHash, PropertyValue, Vault, VaultPath, new_key};

use crate::actions::{board_cards, group_property, property_type, starting_values};
use crate::board::{card_column, column_value, rename_column};
use crate::query::engine::{ViewData, run_rows};
use crate::{ViewDefinition, ViewError};

use super::cells::cell_json;
use super::file::{Database, DatabaseRow, load_database, save_database};

const UNTITLED: &str = "Untitled";

/// Loads and runs the database `file`.
pub fn open_database(vault: &Vault, file: &VaultPath) -> Result<ViewData, ViewError> {
    let database = load_database(vault, file)?;
    Ok(run(&database))
}

/// Adds an "Untitled" row with the values it needs to show in the view.
/// On a board, `column` is the column it was added to.
pub fn add_row(
    vault: &Vault,
    file: &VaultPath,
    column: Option<&str>,
) -> Result<ViewData, ViewError> {
    let mut database = load_database(vault, file)?;
    let data = run(&database);
    let mut row = DatabaseRow {
        key: new_key(),
        title: UNTITLED.to_string(),
        properties: Default::default(),
        extra: Default::default(),
    };
    for property in starting_values(&data, column) {
        row.properties
            .insert(property.key, cell_json(&property.value));
    }
    database.rows.push(row);
    save_and_run(vault, &database)
}

/// Sets one cell of the row `key`. A `Null` value clears the cell.
pub fn set_cell(
    vault: &Vault,
    file: &VaultPath,
    key: &str,
    expected: &ContentHash,
    name: &str,
    value: &PropertyValue,
) -> Result<ViewData, ViewError> {
    let mut database = load_database(vault, file)?;
    let row = database.row_mut(key, expected)?;
    if *value == PropertyValue::Null {
        row.properties.shift_remove(name);
    } else {
        row.properties.insert(name.to_string(), cell_json(value));
    }
    save_and_run(vault, &database)
}

pub fn set_row_title(
    vault: &Vault,
    file: &VaultPath,
    key: &str,
    expected: &ContentHash,
    title: &str,
) -> Result<ViewData, ViewError> {
    let mut database = load_database(vault, file)?;
    let row = database.row_mut(key, expected)?;
    row.title = title.trim().to_string();
    save_and_run(vault, &database)
}

/// Removes the row `key` and its place in every board column.
pub fn delete_row(vault: &Vault, file: &VaultPath, key: &str) -> Result<ViewData, ViewError> {
    let mut database = load_database(vault, file)?;
    let count = database.rows.len();
    database.rows.retain(|row| row.key != key);
    if database.rows.len() == count {
        return Err(ViewError::RowNotFound(file.to_string()));
    }
    for order in database.definition.board.card_order.values_mut() {
        order.retain(|card| card != key);
    }
    save_and_run(vault, &database)
}

/// Moves the card `key` to `to_column` and saves `order` as that column's card order (B-4, B-5).
pub fn move_row_card(
    vault: &Vault,
    file: &VaultPath,
    key: &str,
    to_column: &str,
    order: Vec<String>,
) -> Result<ViewData, ViewError> {
    let mut database = load_database(vault, file)?;
    let data = run(&database);
    let group_by = group_property(&database.definition.board.group_by, file.as_str())?;
    let card = board_cards(&data)
        .find(|card| card.key == key)
        .ok_or_else(|| ViewError::RowNotFound(file.to_string()))?;

    if card_column(card, &group_by) != to_column {
        let kind = property_type(&data, &group_by);
        let value = column_value(kind, to_column, card.properties.get(&group_by));
        let hash = card.hash.clone();
        let row = database.row_mut(key, &hash)?;
        row.properties.insert(group_by, cell_json(&value));
    }
    database
        .definition
        .board
        .card_order
        .insert(to_column.to_string(), order);
    save_and_run(vault, &database)
}

/// Renames a board column by writing the new value into every row in it, in one write.
pub fn rename_database_column(
    vault: &Vault,
    file: &VaultPath,
    from: &str,
    to: &str,
) -> Result<ViewData, ViewError> {
    let to = to.trim();
    if to.is_empty() || from == crate::NO_VALUE {
        return Err(ViewError::InvalidName(to.to_string()));
    }
    let mut database = load_database(vault, file)?;
    let data = run(&database);
    let group_by = group_property(&database.definition.board.group_by, file.as_str())?;
    let kind = property_type(&data, &group_by);

    for card in board_cards(&data).filter(|card| card_column(card, &group_by) == from) {
        let value = column_value(kind, to, card.properties.get(&group_by));
        let row = database.row_mut(&card.key, &card.hash)?;
        row.properties.insert(group_by.clone(), cell_json(&value));
    }
    rename_column(&mut database.definition.board, from, to);
    save_and_run(vault, &database)
}

/// Saves new settings (columns, filters, sort, grouping). The rows stay as they are.
pub fn save_database_settings(
    vault: &Vault,
    file: &VaultPath,
    definition: ViewDefinition,
) -> Result<ViewData, ViewError> {
    let mut database = load_database(vault, file)?;
    // The id and source come from the file's place, never from the UI.
    let id = database.definition.id.clone();
    let source = database.definition.source.clone();
    database.definition = ViewDefinition {
        id,
        source,
        ..definition
    };
    save_and_run(vault, &database)
}

fn run(database: &Database) -> ViewData {
    run_rows(&database.definition, database.view_rows())
}

fn save_and_run(vault: &Vault, database: &Database) -> Result<ViewData, ViewError> {
    save_database(vault, database)?;
    Ok(run(database))
}
