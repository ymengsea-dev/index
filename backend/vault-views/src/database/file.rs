//! A list or board inside a note keeps its settings and every row in one file,
//! `<note>/<name>/database.json`, so 100 rows are one file. Saving keeps keys this app
//! doesn't know, at the top level and inside each row.

use std::fs;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use vault_core::{ContentHash, Vault, VaultPath};

use crate::files::store::merge;
use crate::query::engine::ViewRow;
use crate::{ViewDefinition, ViewError, ViewSource};

use super::cells::cell_value;

/// The database format this app writes. A file with a higher number can't be changed.
pub const DATABASE_SCHEMA_VERSION: u64 = 1;
const SCHEMA_KEY: &str = "schemaVersion";
const ROWS_KEY: &str = "rows";
/// Filled in from the file's place when it is read, so they are never stored.
const NOT_STORED: &[&str] = &["id", "source"];

/// One row: a key, a title and its cells as plain JSON.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DatabaseRow {
    pub key: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub properties: Map<String, Value>,
    /// Row keys this app doesn't know, kept as they were.
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

impl DatabaseRow {
    /// Edits pass this back, so a row changed in another app is never overwritten.
    pub fn hash(&self) -> ContentHash {
        let bytes = serde_json::to_vec(self).unwrap_or_default();
        ContentHash::of(&bytes)
    }
}

/// A database file as read: its settings, its rows, and the whole JSON for keys the app doesn't know.
#[derive(Debug, Clone)]
pub struct Database {
    pub file: VaultPath,
    pub definition: ViewDefinition,
    pub rows: Vec<DatabaseRow>,
    document: Map<String, Value>,
}

impl Database {
    /// The rows as the view engine sees them. Every row points at the database file.
    pub fn view_rows(&self) -> Vec<ViewRow> {
        self.rows
            .iter()
            .map(|row| ViewRow {
                key: row.key.clone(),
                path: self.file.to_string(),
                title: row.title.clone(),
                hash: row.hash(),
                properties: row
                    .properties
                    .iter()
                    .filter_map(|(name, json)| Some((name.clone(), cell_value(json)?)))
                    .collect(),
            })
            .collect()
    }

    /// The row `key`, checked against the `expected` hash the UI saw.
    pub fn row_mut(
        &mut self,
        key: &str,
        expected: &ContentHash,
    ) -> Result<&mut DatabaseRow, ViewError> {
        let file = self.file.to_string();
        let row = self
            .rows
            .iter_mut()
            .find(|row| row.key == key)
            .ok_or_else(|| ViewError::RowNotFound(file.clone()))?;
        if &row.hash() != expected {
            return Err(vault_core::VaultError::ChangedOnDisk(file).into());
        }
        Ok(row)
    }
}

/// Reads `file`, a `database.json` inside the vault.
pub fn load_database(vault: &Vault, file: &VaultPath) -> Result<Database, ViewError> {
    let broken = |message: String| ViewError::BrokenDatabase(file.to_string(), message);
    if file.is_internal() || file.file_name() != vault_core::DATABASE_FILE {
        return Err(ViewError::NotFound(file.to_string()));
    }
    let text = fs::read_to_string(file.to_fs_path(vault.root()))
        .map_err(|_| ViewError::NotFound(file.to_string()))?;
    let Ok(Value::Object(document)) = serde_json::from_str::<Value>(&text) else {
        return Err(broken("not a JSON object".to_string()));
    };

    let mut settings = document.clone();
    settings.remove(ROWS_KEY);
    settings.insert("id".to_string(), Value::from(file.to_string()));
    let source = ViewSource::Database { file: file.clone() };
    let source = serde_json::to_value(source).map_err(|error| broken(error.to_string()))?;
    settings.insert("source".to_string(), source);
    let definition: ViewDefinition = serde_json::from_value(Value::Object(settings))
        .map_err(|error| broken(error.to_string()))?;

    let rows_json = document
        .get(ROWS_KEY)
        .cloned()
        .unwrap_or(Value::Array(Vec::new()));
    let rows: Vec<DatabaseRow> =
        serde_json::from_value(rows_json).map_err(|error| broken(error.to_string()))?;
    Ok(Database {
        file: file.clone(),
        definition,
        rows,
        document,
    })
}

/// Writes `database` over its file through `VaultWriter`, keeping unknown keys.
pub fn save_database(vault: &Vault, database: &Database) -> Result<(), ViewError> {
    let label = database.file.to_string();
    let version = database
        .document
        .get(SCHEMA_KEY)
        .and_then(Value::as_u64)
        .unwrap_or(DATABASE_SCHEMA_VERSION);
    if version > DATABASE_SCHEMA_VERSION {
        return Err(ViewError::NewerDatabase(label));
    }
    let text =
        database_text(database).map_err(|error| ViewError::BrokenDatabase(label.clone(), error))?;
    let target = database.file.to_fs_path(vault.root());
    vault.writer().write(&target, text.as_bytes(), &label)?;
    Ok(())
}

/// Creates a new database file holding `definition` and no rows. Never replaces a file.
pub fn create_database(
    vault: &Vault,
    file: &VaultPath,
    definition: &ViewDefinition,
) -> Result<(), ViewError> {
    let database = Database {
        file: file.clone(),
        definition: definition.clone(),
        rows: Vec::new(),
        document: Map::new(),
    };
    let label = file.to_string();
    let text = database_text(&database)
        .map_err(|error| ViewError::BrokenDatabase(label.clone(), error))?;
    let target = file.to_fs_path(vault.root());
    vault
        .writer()
        .create_new(&target, text.as_bytes(), &label)?;
    Ok(())
}

/// `schemaVersion` first, then the settings, then the rows.
fn database_text(database: &Database) -> Result<String, String> {
    let Value::Object(mut update) =
        serde_json::to_value(&database.definition).map_err(|error| error.to_string())?
    else {
        return Err("the settings are not an object".to_string());
    };
    for key in NOT_STORED {
        update.remove(*key);
    }
    let mut document = database.document.clone();
    merge(&mut document, update);
    let rows = serde_json::to_value(&database.rows).map_err(|error| error.to_string())?;

    let mut ordered = Map::new();
    ordered.insert(SCHEMA_KEY.to_string(), Value::from(DATABASE_SCHEMA_VERSION));
    for (key, value) in document {
        if key != SCHEMA_KEY && key != ROWS_KEY {
            ordered.insert(key, value);
        }
    }
    ordered.insert(ROWS_KEY.to_string(), rows);
    let mut text =
        serde_json::to_string_pretty(&Value::Object(ordered)).map_err(|error| error.to_string())?;
    text.push('\n');
    Ok(text)
}
