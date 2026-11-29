//! Rows of the lists and boards inside notes, so search finds them (L-11, X-5).
//! Each `database.json` sits in a folder inside its note's folder: `Plan/Board/database.json`
//! belongs to `Plan/main.md`, and a hit on one of its rows opens that note.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::time::UNIX_EPOCH;

use rusqlite::{Transaction, params};
use serde_json::Value;
use vault_core::{DATABASE_FILE, Vault, VaultPath};

use crate::{IndexError, NoteIndex, SyncReport};

/// One database file and the note it lives in.
struct DatabaseFile {
    path: VaultPath,
    note: VaultPath,
    modified_ms: i64,
    size: i64,
}

impl NoteIndex {
    /// Indexes the databases inside `notes` whose time or size changed, and drops the gone ones.
    pub(crate) fn sync_databases(
        &self,
        vault: &Vault,
        notes: &[VaultPath],
        report: &mut SyncReport,
    ) -> Result<(), IndexError> {
        let known = self.known_databases()?;
        let mut present = HashSet::new();
        let mut connection = self.lock();
        let transaction = connection.transaction()?;

        for file in database_files(vault, notes) {
            present.insert(file.path.to_string());
            let unchanged = known.get(file.path.as_str()) == Some(&(file.modified_ms, file.size));
            if unchanged {
                continue;
            }
            // A file that can't be read is left out until it is fixed.
            let Some((name, rows)) = read_rows(vault, &file.path) else {
                remove_database(&transaction, file.path.as_str())?;
                continue;
            };
            upsert_database(&transaction, &file, &name, &rows)?;
            report.indexed += 1;
        }
        for path in known.keys().filter(|path| !present.contains(*path)) {
            remove_database(&transaction, path)?;
            report.removed += 1;
        }
        transaction.commit()?;
        Ok(())
    }

    fn known_databases(&self) -> Result<HashMap<String, (i64, i64)>, IndexError> {
        let connection = self.lock();
        let mut statement = connection.prepare("SELECT path, modified_ms, size FROM databases")?;
        let rows = statement.query_map([], |row| {
            Ok((row.get::<_, String>(0)?, (row.get(1)?, row.get(2)?)))
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }
}

/// Every `database.json` one folder down inside a note folder.
fn database_files(vault: &Vault, notes: &[VaultPath]) -> Vec<DatabaseFile> {
    let mut files = Vec::new();
    for note in notes.iter().filter(|note| note.is_note_file()) {
        let folder = note.note_root();
        let Ok(items) = fs::read_dir(folder.to_fs_path(vault.root())) else {
            continue;
        };
        for item in items.filter_map(Result::ok) {
            let Ok(name) = item.file_name().into_string() else {
                continue;
            };
            let Ok(path) = folder.join(&name).and_then(|sub| sub.join(DATABASE_FILE)) else {
                continue;
            };
            if let Some((modified_ms, size)) = file_stat(vault, &path) {
                files.push(DatabaseFile {
                    path,
                    note: note.clone(),
                    modified_ms,
                    size,
                });
            }
        }
    }
    files
}

/// The database's name and each row's title and cell text.
fn read_rows(vault: &Vault, path: &VaultPath) -> Option<(String, Vec<(String, String)>)> {
    let text = fs::read_to_string(path.to_fs_path(vault.root())).ok()?;
    let document: Value = serde_json::from_str(&text).ok()?;
    let name = document
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let rows = document.get("rows").and_then(Value::as_array)?;
    let rows = rows
        .iter()
        .map(|row| {
            let title = row.get("title").and_then(Value::as_str).unwrap_or_default();
            let cells = row.get("properties").and_then(Value::as_object);
            let body: Vec<String> = cells
                .into_iter()
                .flat_map(|cells| cells.values())
                .map(cell_text)
                .filter(|text| !text.is_empty())
                .collect();
            (title.to_string(), body.join("\n"))
        })
        .collect();
    Some((name.to_string(), rows))
}

/// "Doing", "3", "web, docs" for the search text. Objects are not cells.
fn cell_text(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Number(number) => number.to_string(),
        Value::Bool(flag) => flag.to_string(),
        Value::Array(items) => items.iter().map(cell_text).collect::<Vec<_>>().join(", "),
        Value::Null | Value::Object(_) => String::new(),
    }
}

fn upsert_database(
    transaction: &Transaction<'_>,
    file: &DatabaseFile,
    name: &str,
    rows: &[(String, String)],
) -> Result<(), IndexError> {
    remove_database(transaction, file.path.as_str())?;
    transaction.execute(
        "INSERT INTO databases (path, note_path, name, modified_ms, size) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![file.path.as_str(), file.note.as_str(), name, file.modified_ms, file.size],
    )?;
    let id = transaction.last_insert_rowid();
    for (title, body) in rows {
        transaction.execute(
            "INSERT INTO db_rows_fts (title, body, database_id) VALUES (?1, ?2, ?3)",
            params![title, body, id],
        )?;
    }
    Ok(())
}

fn remove_database(transaction: &Transaction<'_>, path: &str) -> Result<(), IndexError> {
    transaction.execute(
        "DELETE FROM db_rows_fts WHERE database_id IN (SELECT id FROM databases WHERE path = ?1)",
        [path],
    )?;
    transaction.execute("DELETE FROM databases WHERE path = ?1", [path])?;
    Ok(())
}

/// Modified time in milliseconds and size in bytes, or `None` if there is no such file.
pub(crate) fn file_stat(vault: &Vault, path: &VaultPath) -> Option<(i64, i64)> {
    let metadata = fs::metadata(path.to_fs_path(vault.root())).ok()?;
    if !metadata.is_file() {
        return None;
    }
    let modified = metadata.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    let modified_ms = i64::try_from(modified.as_millis()).ok()?;
    let size = i64::try_from(metadata.len()).ok()?;
    Some((modified_ms, size))
}
