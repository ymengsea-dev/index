#[derive(Debug, thiserror::Error)]
pub enum IndexError {
    #[error("The search index could not be read or written: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("{0}")]
    Vault(#[from] crate::infrastructure::filesystem::error::VaultError),

    #[error("The search index folder could not be created: {0}")]
    Io(String),
}
