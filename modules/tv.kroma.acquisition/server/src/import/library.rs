//! The library an import lands in: the one the settings name, or else the first
//! that holds this kind of title.

use std::path::PathBuf;

use anyhow::{Result, anyhow};

use kroma::domain::RequestKind;
use kroma::host::{HostStorage, LibraryFolders};

const AUTO: &str = "Auto";

pub(super) fn target_library<S: HostStorage>(
    state: &S,
    kind: RequestKind,
) -> Result<LibraryFolders> {
    let (setting, wanted_kind) = match kind {
        RequestKind::Movie => ("acqMovieLibrary", "movies"),
        RequestKind::Show => ("acqSeriesLibrary", "shows"),
    };
    let libraries = state.library_folders();
    named(&libraries, &state.setting_str(setting, AUTO))
        .or_else(|| libraries.iter().find(|library| library.kind == wanted_kind))
        .or_else(|| libraries.first())
        .cloned()
        .ok_or_else(|| anyhow!("no library configured"))
}

pub(super) fn root_of(library: &LibraryFolders) -> Result<PathBuf> {
    library
        .folders
        .first()
        .map(PathBuf::from)
        .ok_or_else(|| anyhow!("library {} has no folder", library.name))
}

fn named<'a>(libraries: &'a [LibraryFolders], preferred: &str) -> Option<&'a LibraryFolders> {
    if preferred.is_empty() || preferred == AUTO {
        return None;
    }
    libraries.iter().find(|library| library.name == preferred)
}

#[cfg(test)]
mod tests;
