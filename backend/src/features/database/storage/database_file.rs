//! A list or board inside a note keeps its settings in `<note>/<name>/database.json`.
//! Its rows are notes in the same folder (`Plan/Board/Card/main.md`), so each card is a
//! full page. Saving keeps keys this app doesn't know.

use std::fs;

use serde::Deserialize;
use serde_json::{Map, Value};
use crate::features::workspace::service::Vault;
use crate::infrastructure::filesystem::vault_path::VaultPath;

use crate::features::database::storage::store::merge;
use crate::features::database::storage::definition::{ViewDefinition, ViewSource};
use crate::features::database::error::ViewError;

/// The database format this app writes. A file with a higher number can't be changed.
/// Version 1 kept every row in the file; version 2 keeps rows as notes (see `migrate.rs`).
pub const DATABASE_SCHEMA_VERSION: u64 = 2;
const SCHEMA_KEY: &str = "schemaVersion";
pub(crate) const ROWS_KEY: &str = "rows";
/// Filled in from the file's place when it is read, so they are never stored.
const NOT_STORED: &[&str] = &["id", "source"];

/// A row as version 1 stored it, read only to turn it into a note.
#[derive(Debug, Clone, Deserialize)]
pub(crate) struct LegacyRow {
    pub key: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub properties: Map<String, Value>,
    #[serde(default)]
    pub body: String,
}

/// A database file as read: its settings, and the whole JSON for keys the app doesn't know.
#[derive(Debug, Clone)]
pub struct Database {
    pub file: VaultPath,
    pub definition: ViewDefinition,
    document: Map<String, Value>,
}

impl Database {
    /// The format version in the file; a file without one is version 1.
    pub(crate) fn version(&self) -> u64 {
        self.document
            .get(SCHEMA_KEY)
            .and_then(Value::as_u64)
            .unwrap_or(1)
    }

    /// Version 1 rows still in the file.
    pub(crate) fn legacy_rows(&self) -> Result<Vec<LegacyRow>, ViewError> {
        let Some(rows) = self.document.get(ROWS_KEY) else {
            return Ok(Vec::new());
        };
        serde_json::from_value(rows.clone())
            .map_err(|error| ViewError::BrokenDatabase(self.file.to_string(), error.to_string()))
    }

    /// Drops the version 1 rows, once they are notes.
    pub(crate) fn forget_rows(&mut self) {
        self.document.remove(ROWS_KEY);
    }
}

/// True when the view id names a database file rather than a saved view.
pub fn is_database_id(id: &str) -> bool {
    id.ends_with(&format!("/{}", crate::infrastructure::filesystem::vault_path::DATABASE_FILE))
}

/// Reads `file`, a `database.json` inside the vault.
pub fn load_database(vault: &Vault, file: &VaultPath) -> Result<Database, ViewError> {
    let broken = |message: String| ViewError::BrokenDatabase(file.to_string(), message);
    if file.is_internal() || file.file_name() != crate::infrastructure::filesystem::vault_path::DATABASE_FILE {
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
    Ok(Database {
        file: file.clone(),
        definition,
        document,
    })
}

/// Writes `database` over its file through `VaultWriter`, keeping unknown keys.
pub fn save_database(vault: &Vault, database: &Database) -> Result<(), ViewError> {
    let label = database.file.to_string();
    if database.version() > DATABASE_SCHEMA_VERSION {
        return Err(ViewError::NewerDatabase(label));
    }
    let text =
        database_text(database).map_err(|error| ViewError::BrokenDatabase(label.clone(), error))?;
    let target = database.file.to_fs_path(vault.root());
    vault.writer().write(&target, text.as_bytes(), &label)?;
    Ok(())
}

/// Creates a new database file holding `definition`. Never replaces a file.
pub fn create_database(
    vault: &Vault,
    file: &VaultPath,
    definition: &ViewDefinition,
) -> Result<(), ViewError> {
    let database = Database {
        file: file.clone(),
        definition: definition.clone(),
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

/// `schemaVersion` first, then the settings.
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

    let mut ordered = Map::new();
    ordered.insert(SCHEMA_KEY.to_string(), Value::from(DATABASE_SCHEMA_VERSION));
    for (key, value) in document {
        if key != SCHEMA_KEY {
            ordered.insert(key, value);
        }
    }
    let mut text =
        serde_json::to_string_pretty(&Value::Object(ordered)).map_err(|error| error.to_string())?;
    text.push('\n');
    Ok(text)
}
