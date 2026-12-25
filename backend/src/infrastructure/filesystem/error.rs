use std::io;

/// Everything that can go wrong with the vault's files. Messages are shown to the user.
#[derive(Debug, thiserror::Error)]
pub enum VaultError {
    #[error("\"{0}\" is not a valid path inside the vault.")]
    InvalidPath(String),

    #[error("\"{0}\" is not a folder.")]
    NotAFolder(String),

    #[error("\"{0}\" was not found.")]
    NotFound(String),

    /// Holds the vault path; the message names only the item and its folder.
    #[error("{}", already_exists_message(.0))]
    AlreadyExists(String),

    #[error("\"{0}\" is not a text file.")]
    NotText(String),

    #[error("\"{0}\" changed on disk since it was opened.")]
    ChangedOnDisk(String),

    #[error("The note's front matter is not valid YAML: {0}")]
    BadFrontMatter(String),

    #[error("\"{0}\" cannot be saved as a property.")]
    InvalidProperty(String),

    #[error("{0} was saved by a newer version of the app, so it can't be changed here.")]
    NewerSettings(String),

    #[error("\"{0}\" is not a PDF file.")]
    NotAPdf(String),

    #[error("\"{0}\" is not an image this app can show (PNG, JPEG, GIF or WebP).")]
    NotAnImage(String),

    #[error("\"{0}\" is not a theme this app can use: it needs a name and #rrggbb colours.")]
    BadTheme(String),

    #[error("Could not {action} \"{path}\": {source}")]
    Io {
        action: &'static str,
        path: String,
        #[source]
        source: io::Error,
    },
}

impl VaultError {
    /// Builds a `map_err` closure for an I/O call, keeping the action and path for the message.
    pub(crate) fn io(
        action: &'static str,
        path: impl Into<String>,
    ) -> impl FnOnce(io::Error) -> Self {
        let path = path.into();
        move |source| match source.kind() {
            io::ErrorKind::NotFound => Self::NotFound(path),
            io::ErrorKind::AlreadyExists => Self::AlreadyExists(path),
            _ => Self::Io {
                action,
                path,
                source,
            },
        }
    }
}

/// "Plan/Board 2/Ideas" reads as: There's already something named "Ideas" in "Board 2".
/// A note's `main.md` is left out, so the note is named by its folder.
fn already_exists_message(path: &str) -> String {
    let trimmed = path.strip_suffix("/main.md").unwrap_or(path);
    let (folder, name) = match trimmed.rsplit_once('/') {
        Some((folder, name)) => (folder.rsplit('/').next().unwrap_or(folder), name),
        None => ("", trimmed),
    };
    if folder.is_empty() {
        format!("There's already something named \"{name}\" in this vault. Choose another name.")
    } else {
        format!("There's already something named \"{name}\" in \"{folder}\". Choose another name.")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn already_exists_names_the_item_and_its_folder() {
        let nested = VaultError::AlreadyExists("Research/Board 2/huh i love you ?".to_string());
        assert_eq!(
            nested.to_string(),
            "There's already something named \"huh i love you ?\" in \"Board 2\". Choose another name."
        );
        let note = VaultError::AlreadyExists("Plan/main.md".to_string());
        assert_eq!(
            note.to_string(),
            "There's already something named \"Plan\" in this vault. Choose another name."
        );
    }
}
