//! Putting a release's bytes where the library expects them. Hardlink first
//! (the torrent keeps seeding from its download folder for free), reflink or
//! copy across filesystems.

use std::path::{Path, PathBuf};

use anyhow::Result;
use kroma::host::{HostCtx, files};

use super::recycle::retire;
use super::shelf::ext_of;

/// What happens when the library already has a file of that name. An upgrade
/// must land even then: a PROPER of the same quality renders to the same name.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(super) enum Placement {
    Skip,
    Replace,
    Beside,
}

#[derive(Clone, Copy)]
pub(super) struct Placer<'a> {
    pub(super) host: &'a dyn HostCtx,
    pub(super) mode: Placement,
}

impl Placer<'_> {
    pub(super) fn place(&self, src: &Path, dest: &Path) -> Result<PathBuf> {
        if !dest.exists() {
            return write_to(src, dest.to_path_buf());
        }
        match self.mode {
            Placement::Skip => Ok(dest.to_path_buf()),
            Placement::Replace => self.replace(src, dest),
            Placement::Beside => write_to(src, numbered_path(dest, Path::exists)),
        }
    }

    fn replace(&self, src: &Path, dest: &Path) -> Result<PathBuf> {
        let staged = dest.with_extension("kroma-upgrade");
        let _ = std::fs::remove_file(&staged);
        let staged = write_to(src, staged)?;
        retire(self.host, dest)?;
        std::fs::rename(&staged, dest)?;
        Ok(dest.to_path_buf())
    }
}

/// `dest` with the first number after its name that is not taken: `Film (2).mkv`.
pub(super) fn numbered_path(dest: &Path, is_taken: impl Fn(&Path) -> bool) -> PathBuf {
    let stem = dest
        .file_stem()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or("release");
    let ext = ext_of(dest);
    let mut number = 2u64;
    loop {
        let candidate = dest.with_file_name(format!("{stem} ({number}).{ext}"));
        if !is_taken(&candidate) {
            return candidate;
        }
        number += 1;
    }
}

fn write_to(src: &Path, dest: PathBuf) -> Result<PathBuf> {
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent)?;
    }
    if std::fs::hard_link(src, &dest).is_err() {
        files::copy(src, &dest).map_err(anyhow::Error::msg)?;
    }
    Ok(dest)
}

#[cfg(test)]
mod tests;
