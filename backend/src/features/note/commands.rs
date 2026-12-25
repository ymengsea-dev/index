use std::process::Command;

use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use crate::infrastructure::filesystem::hash::ContentHash;
use crate::features::attachment::service::IMAGE_EXTENSIONS;
use crate::features::workspace::service::NoteFile;
use crate::features::note::front_matter::PropertyValue;
use crate::features::note::trash::TrashEntry;
use crate::infrastructure::filesystem::vault_path::VaultPath;

use crate::shared::background::run_in_background;
use crate::shared::error::{CommandError, CommandResult, ErrorCode};
use crate::state::AppState;

#[tauri::command]
pub async fn note_read(path: VaultPath, state: State<'_, AppState>) -> CommandResult<NoteFile> {
    Ok(state.vault()?.read_note(&path)?)
}

/// Saves only if the file still matches `expected_hash`; otherwise returns `changed-on-disk`.
#[tauri::command]
pub async fn note_save(
    path: VaultPath,
    content: String,
    expected_hash: ContentHash,
    state: State<'_, AppState>,
) -> CommandResult<NoteFile> {
    let result = state.vault()?.save_note(&path, &content, &expected_hash)?;
    state.request_index_sync();
    Ok(result)
}

/// Sets one front matter property, changing only its line (L-5). Never adds a key.
#[tauri::command]
pub async fn note_set_property(
    path: VaultPath,
    key: String,
    value: PropertyValue,
    expected_hash: ContentHash,
    state: State<'_, AppState>,
) -> CommandResult<NoteFile> {
    let result = state
        .vault()?
        .set_note_property(&path, &key, &value, &expected_hash)?;
    state.request_index_sync();
    Ok(result)
}

#[tauri::command]
pub async fn note_create(
    folder: Option<VaultPath>,
    state: State<'_, AppState>,
) -> CommandResult<NoteFile> {
    let result = state.vault()?.create_note(folder.as_ref())?;
    state.request_index_sync();
    Ok(result)
}

/// Creates a folder for grouping notes; a taken name gets a number. Returns its path.
#[tauri::command]
pub async fn folder_create(
    parent: Option<VaultPath>,
    name: String,
    state: State<'_, AppState>,
) -> CommandResult<VaultPath> {
    Ok(state.vault()?.create_folder(parent.as_ref(), &name)?)
}

#[tauri::command]
pub async fn note_rename(
    path: VaultPath,
    new_name: String,
    state: State<'_, AppState>,
) -> CommandResult<VaultPath> {
    let result = state.vault()?.rename(&path, &new_name)?;
    state.request_index_sync();
    Ok(result)
}

#[tauri::command]
pub async fn note_move(
    path: VaultPath,
    folder: Option<VaultPath>,
    state: State<'_, AppState>,
) -> CommandResult<VaultPath> {
    let result = state.vault()?.move_into(&path, folder.as_ref())?;
    state.request_index_sync();
    Ok(result)
}

/// Archives a note in `.vault/trash`. It can be restored from Settings → Archive.
#[tauri::command]
pub async fn note_delete(path: VaultPath, state: State<'_, AppState>) -> CommandResult<TrashEntry> {
    let result = state.vault()?.delete(&path)?;
    state.request_index_sync();
    Ok(result)
}

/// Deletes a note for good, without keeping it in the archive.
#[tauri::command]
pub async fn note_delete_forever(path: VaultPath, state: State<'_, AppState>) -> CommandResult<()> {
    state.vault()?.delete_forever(&path)?;
    state.request_index_sync();
    Ok(())
}

#[tauri::command]
pub async fn trash_list(state: State<'_, AppState>) -> CommandResult<Vec<TrashEntry>> {
    Ok(state.vault()?.trash()?)
}

#[tauri::command]
pub async fn trash_restore(id: String, state: State<'_, AppState>) -> CommandResult<VaultPath> {
    let result = state.vault()?.restore(&id)?;
    state.request_index_sync();
    Ok(result)
}

/// Removes one archived note for good, before its keep period ends.
#[tauri::command]
pub async fn trash_remove(id: String, state: State<'_, AppState>) -> CommandResult<()> {
    Ok(state.vault()?.remove_archived(&id)?)
}

/// Shows the native image picker and copies the chosen image into the note's `assets/` (E-4).
/// Returns its vault path, or null when the user cancelled.
#[tauri::command]
pub async fn note_add_image(
    app: AppHandle,
    state: State<'_, AppState>,
    note: VaultPath,
) -> CommandResult<Option<VaultPath>> {
    let vault = state.vault()?;
    let dialog = app
        .dialog()
        .file()
        .set_title("Add an Image")
        .add_filter("Images", &IMAGE_EXTENSIONS);
    let picked = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_file())
        .await
        .map_err(|error| CommandError::new(ErrorCode::Io, error.to_string()))?;
    let Some(source) = picked.and_then(|file| file.into_path().ok()) else {
        return Ok(None);
    };
    let path = run_in_background(move || vault.add_attachment(&note, &source)).await?;
    Ok(Some(path))
}

/// "Show in Finder": opens a Finder window with the file selected.
/// Runs macOS's own `open -R` on a vault path, never a program or path from the UI.
#[tauri::command]
pub async fn note_reveal(path: VaultPath, state: State<'_, AppState>) -> CommandResult<()> {
    let vault = state.vault()?;
    let target = path.to_fs_path(vault.root());
    if !target.exists() {
        return Err(CommandError::new(
            ErrorCode::NotFound,
            format!("{path} is not in the vault."),
        ));
    }
    // Waited for, so no finished `open` process is left behind.
    run_in_background(move || {
        Command::new("/usr/bin/open")
            .arg("-R")
            .arg(&target)
            .status()
            .map_err(|error| CommandError::new(ErrorCode::Io, error.to_string()))
    })
    .await?;
    Ok(())
}
