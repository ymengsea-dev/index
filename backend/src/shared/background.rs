//! Shared by every feature's commands.

use crate::shared::error::{CommandError, CommandResult, ErrorCode};

/// Runs slow file work on a blocking thread, so the async runtime stays free.
pub(crate) async fn run_in_background<T, E, F>(work: F) -> CommandResult<T>
where
    T: Send + 'static,
    E: Into<CommandError> + Send + 'static,
    F: FnOnce() -> Result<T, E> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|error| CommandError::new(ErrorCode::Io, error.to_string()))?
        .map_err(Into::into)
}
