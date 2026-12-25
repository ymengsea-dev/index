//! The backend: one folder per feature, plus technical code they share.

pub mod features;
pub mod infrastructure;
pub mod shared;
pub mod state;

use std::process::ExitCode;

use crate::state::AppState;

/// Builds and runs the Tauri app.
pub fn run() -> ExitCode {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .on_window_event(|window, event| {
            features::lifecycle::quit::on_window_event(window, event);
            features::transfer::file_drop::on_window_event(window, event);
        })
        .invoke_handler(tauri::generate_handler![
            features::lifecycle::commands::app_info,
            features::lifecycle::quit::app_quit,
            features::workspace::commands::vault_choose,
            features::workspace::commands::vault_restore,
            features::workspace::commands::vault_tree,
            features::workspace::commands::vault_adopt_preview,
            features::workspace::commands::vault_adopt,
            features::note::commands::note_read,
            features::note::commands::note_save,
            features::note::commands::note_set_property,
            features::note::commands::note_create,
            features::note::commands::folder_create,
            features::note::commands::note_rename,
            features::note::commands::note_move,
            features::note::commands::note_delete,
            features::note::commands::note_add_image,
            features::note::commands::note_reveal,
            features::note::commands::trash_list,
            features::note::commands::trash_restore,
            features::note::commands::trash_remove,
            features::note::commands::note_delete_forever,
            features::search::commands::search_notes,
            features::database::commands::view_list,
            features::database::commands::view_create,
            features::database::commands::view_save,
            features::database::commands::view_open,
            features::database::commands::view_new_note,
            features::database::commands::view_move_card,
            features::database::commands::view_rename_column,
            features::database::commands::view_remove_column,
            features::database::inline_commands::database_create,
            features::settings::commands::settings_get,
            features::settings::commands::settings_save_vault,
            features::settings::commands::settings_save_local,
            features::settings::commands::theme_list,
            features::settings::commands::theme_import,
            features::settings::commands::theme_export,
            features::code::commands::code_runners,
            features::code::commands::code_run,
            features::code::commands::code_stop,
            features::book::commands::book_list,
            features::book::commands::book_import,
            features::book::commands::book_read,
            features::book::commands::book_cover,
            features::book::commands::book_save_details,
            features::book::commands::book_save_position,
            features::book::commands::reader_data,
            features::transfer::commands::io_import_folder,
            features::transfer::commands::io_import_files,
            features::transfer::commands::io_cancel,
            features::transfer::commands::io_export_zip,
            features::transfer::commands::note_export_markdown,
            features::transfer::commands::note_export_html,
        ])
        .build(tauri::generate_context!());

    match app {
        Ok(app) => {
            app.run(features::lifecycle::quit::on_run_event);
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("Notes could not start: {error}");
            ExitCode::FAILURE
        }
    }
}
