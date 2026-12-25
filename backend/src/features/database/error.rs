#[derive(Debug, thiserror::Error)]
pub enum ViewError {
    #[error("The view \"{0}\" was not found.")]
    NotFound(String),

    #[error("The view file {0}.json could not be read: {1}")]
    Broken(String, String),

    #[error(
        "The view {0}.json was saved by a newer version of the app, so it can't be changed here."
    )]
    NewerVersion(String),

    #[error("A view needs a name.")]
    InvalidName(String),

    #[error("The views folder could not be created: {0}")]
    Io(String),

    #[error("The database {0} could not be read: {1}")]
    BrokenDatabase(String, String),

    #[error(
        "The database {0} was saved by a newer version of the app, so it can't be changed here."
    )]
    NewerDatabase(String),

    #[error("{0}")]
    Vault(#[from] crate::infrastructure::filesystem::error::VaultError),

    #[error("{0}")]
    Index(#[from] crate::infrastructure::search_index::error::IndexError),
}
