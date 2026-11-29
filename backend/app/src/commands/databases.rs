//! Lists and boards inside notes, whose rows live in one `database.json` (L-11).
//! Every change returns the view run again, so the UI shows the file as written.

use tauri::State;
use vault_core::{ContentHash, PropertyValue, VaultPath};
use vault_views::{ViewData, ViewDefinition, ViewKind};

use super::run_in_background;
use crate::error::CommandResult;
use crate::state::AppState;

/// `/List view` or `/Board view` in a note: `<note>/Board/database.json`. Returns the
/// folder's name, which the editor puts in a ```` ```view ```` block.
#[tauri::command]
pub async fn database_create(
    note_path: VaultPath,
    kind: ViewKind,
    state: State<'_, AppState>,
) -> CommandResult<String> {
    let vault = state.vault()?;
    let folder =
        run_in_background(move || vault_views::create_inline_view(&vault, &note_path, kind))
            .await?;
    state.request_index_sync();
    Ok(folder)
}

#[tauri::command]
pub async fn database_open(file: VaultPath, state: State<'_, AppState>) -> CommandResult<ViewData> {
    let vault = state.vault()?;
    run_in_background(move || vault_views::open_database(&vault, &file)).await
}

/// "New row" in a list, or "Add card" in a board column.
#[tauri::command]
pub async fn database_add_row(
    file: VaultPath,
    column: Option<String>,
    state: State<'_, AppState>,
) -> CommandResult<ViewData> {
    let vault = state.vault()?;
    let data =
        run_in_background(move || vault_views::add_row(&vault, &file, column.as_deref())).await?;
    state.request_index_sync();
    Ok(data)
}

/// Sets one cell. `expected_hash` is the row's hash as the UI saw it.
#[tauri::command]
pub async fn database_set_cell(
    file: VaultPath,
    row_key: String,
    expected_hash: ContentHash,
    name: String,
    value: PropertyValue,
    state: State<'_, AppState>,
) -> CommandResult<ViewData> {
    let vault = state.vault()?;
    let data = run_in_background(move || {
        vault_views::set_cell(&vault, &file, &row_key, &expected_hash, &name, &value)
    })
    .await?;
    state.request_index_sync();
    Ok(data)
}

#[tauri::command]
pub async fn database_set_title(
    file: VaultPath,
    row_key: String,
    expected_hash: ContentHash,
    title: String,
    state: State<'_, AppState>,
) -> CommandResult<ViewData> {
    let vault = state.vault()?;
    let data = run_in_background(move || {
        vault_views::set_row_title(&vault, &file, &row_key, &expected_hash, &title)
    })
    .await?;
    state.request_index_sync();
    Ok(data)
}

#[tauri::command]
pub async fn database_delete_row(
    file: VaultPath,
    row_key: String,
    state: State<'_, AppState>,
) -> CommandResult<ViewData> {
    let vault = state.vault()?;
    let data = run_in_background(move || vault_views::delete_row(&vault, &file, &row_key)).await?;
    state.request_index_sync();
    Ok(data)
}

/// A card dropped in `column` at the place given by `order` (B-4, B-5).
#[tauri::command]
pub async fn database_move_card(
    file: VaultPath,
    row_key: String,
    column: String,
    order: Vec<String>,
    state: State<'_, AppState>,
) -> CommandResult<ViewData> {
    let vault = state.vault()?;
    let data = run_in_background(move || {
        vault_views::move_row_card(&vault, &file, &row_key, &column, order)
    })
    .await?;
    state.request_index_sync();
    Ok(data)
}

#[tauri::command]
pub async fn database_rename_column(
    file: VaultPath,
    from: String,
    to: String,
    state: State<'_, AppState>,
) -> CommandResult<ViewData> {
    let vault = state.vault()?;
    let data =
        run_in_background(move || vault_views::rename_database_column(&vault, &file, &from, &to))
            .await?;
    state.request_index_sync();
    Ok(data)
}

/// Saves columns, filters, sort and grouping. The rows stay as they are.
#[tauri::command]
pub async fn database_save_settings(
    file: VaultPath,
    definition: ViewDefinition,
    state: State<'_, AppState>,
) -> CommandResult<ViewData> {
    let vault = state.vault()?;
    let data =
        run_in_background(move || vault_views::save_database_settings(&vault, &file, definition))
            .await?;
    state.request_index_sync();
    Ok(data)
}
