//! Where a file an upgrade replaced goes: into the recycle bin when one is set,
//! kept there for a number of days, or straight away when none is.

use std::path::{Path, PathBuf};

use kroma::host::HostCtx;
use kroma_recycle::{subtitles_of, Bin};

/// What became of a replaced file.
#[derive(Debug, PartialEq, Eq)]
pub(super) enum Retired {
    Deleted,
    Recycled(PathBuf),
}

pub(super) fn retire_with_subtitles(host: &dyn HostCtx, video: &Path) -> std::io::Result<Retired> {
    for subtitle in subtitles_of(video) {
        if let Err(e) = retire(host, &subtitle) {
            tracing::warn!(file = %subtitle.display(), "a subtitle file stayed behind: {e}");
        }
    }
    retire(host, video)
}

/// Takes a replaced file out of the library.
pub(super) fn retire(host: &dyn HostCtx, path: &Path) -> std::io::Result<Retired> {
    match Bin::chosen(host) {
        Some(bin) => bin.take(path).map(Retired::Recycled),
        None => std::fs::remove_file(path).map(|()| Retired::Deleted),
    }
}

/// Clears what has sat in the recycle bin longer than `acqRecycleDays`.
pub fn empty_recycle_bin(host: &dyn HostCtx) -> usize {
    Bin::chosen(host).map_or(0, |bin| bin.clear())
}

#[cfg(test)]
mod tests;
