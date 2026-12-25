//! Lists and boards inside notes (L-11). Once made, a database opens and changes through
//! the view commands, with its `database.json` path as the view id.

use tauri::State;
use crate::infrastructure::filesystem::vault_path::VaultPath;
use crate::features::database::storage::definition::ViewKind;

use crate::shared::background::run_in_background;
use crate::shared::error::CommandResult;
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
        run_in_background(move || crate::features::database::inline::create_inline_view(&vault, &note_path, kind))
            .await?;
    state.request_index_sync();
    Ok(folder)
}
