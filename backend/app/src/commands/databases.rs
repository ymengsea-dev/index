//! Lists and boards inside notes (L-11). Once made, a database opens and changes through
//! the view commands, with its `database.json` path as the view id.

use tauri::State;
use vault_core::VaultPath;
use vault_views::ViewKind;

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
