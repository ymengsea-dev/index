use serde::Serialize;
use std::path::PathBuf;

use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use ts_rs::TS;
use crate::features::note::keys::AdoptReport;
use crate::features::note::tree::TreeEntry;
use crate::features::workspace::service::Vault;
use crate::infrastructure::filesystem::vault_path::VaultPath;
use crate::features::settings::service::{load_app_settings, remember_vault};

use crate::shared::background::run_in_background;
use crate::shared::error::{CommandError, CommandResult, ErrorCode};
use crate::state::AppState;

const DEFAULT_VAULT_NAME: &str = "Index";

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct VaultInfo {
    pub name: String,
    pub root: String,
}

impl VaultInfo {
    fn of(vault: &Vault) -> Self {
        Self {
            name: vault.name(),
            root: vault.root().display().to_string(),
        }
    }
}

/// Shows the native folder picker and opens the chosen folder.
/// The picker runs here, not in the UI, so the UI never sends raw file-system paths.
#[tauri::command]
pub async fn vault_choose(
    app: AppHandle,
    state: State<'_, AppState>,
) -> CommandResult<Option<VaultInfo>> {
    let dialog = app.dialog().file().set_title("Open a Folder as a Vault");
    let picked = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_folder())
        .await
        .map_err(|error| CommandError::new(ErrorCode::Io, error.to_string()))?;

    let Some(folder) = picked else {
        return Ok(None);
    };
    let path = folder.into_path().map_err(|_| {
        CommandError::new(
            ErrorCode::InvalidPath,
            "That location is not a folder on this Mac.",
        )
    })?;

    let vault = state.open_vault(Vault::open(path)?, &app)?;
    // Remembering is a convenience; failing to write app.json must not block opening.
    if let Ok(app_json) = app_json_path(&app) {
        let _ = remember_vault(&app_json, vault.root(), &state.app_writer);
    }
    Ok(Some(VaultInfo::of(&vault)))
}

/// Opens the vault from last time (S-1). On first launch, or when that folder is gone,
/// opens `~/Index` instead, creating it if needed, so the app always starts with a vault.
#[tauri::command]
pub async fn vault_restore(
    app: AppHandle,
    state: State<'_, AppState>,
) -> CommandResult<Option<VaultInfo>> {
    let app_json = app_json_path(&app)?;
    let last = load_app_settings(&app_json).last_vault;
    if let Some(vault) = last.and_then(|root| Vault::open(root).ok()) {
        let vault = state.open_vault(vault, &app)?;
        return Ok(Some(VaultInfo::of(&vault)));
    }

    let folder = default_vault_folder(&app)?;
    std::fs::create_dir_all(&folder).map_err(|error| {
        CommandError::new(
            ErrorCode::Io,
            format!("Couldn't create {}: {error}", folder.display()),
        )
    })?;
    let vault = state.open_vault(Vault::open(&folder)?, &app)?;
    // Remembering is a convenience; failing to write app.json must not block opening.
    let _ = remember_vault(&app_json, vault.root(), &state.app_writer);
    Ok(Some(VaultInfo::of(&vault)))
}

/// `~/Index`: outside Documents, so iCloud Drive never offloads the notes.
fn default_vault_folder(app: &AppHandle) -> CommandResult<PathBuf> {
    let home = app
        .path()
        .home_dir()
        .map_err(|error| CommandError::new(ErrorCode::Io, error.to_string()))?;
    Ok(home.join(DEFAULT_VAULT_NAME))
}

/// `app.json` lives in the app-support folder, outside every vault.
fn app_json_path(app: &AppHandle) -> CommandResult<PathBuf> {
    let folder = app
        .path()
        .app_config_dir()
        .map_err(|error| CommandError::new(ErrorCode::Io, error.to_string()))?;
    Ok(folder.join("app.json"))
}

#[tauri::command]
pub async fn vault_tree(state: State<'_, AppState>) -> CommandResult<Vec<TreeEntry>> {
    Ok(state.vault()?.tree()?)
}

/// Notes that "adopt vault" would give a key, for the preview (V-5).
#[tauri::command]
pub async fn vault_adopt_preview(state: State<'_, AppState>) -> CommandResult<Vec<VaultPath>> {
    let vault = state.vault()?;
    run_in_background(move || vault.notes_without_key()).await
}

/// Backs up every note without a key, then adds the keys (V-5).
#[tauri::command]
pub async fn vault_adopt(state: State<'_, AppState>) -> CommandResult<AdoptReport> {
    let vault = state.vault()?;
    let report = run_in_background(move || vault.adopt()).await?;
    state.request_index_sync();
    Ok(report)
}
