//! Where a file an upgrade replaced goes: into the recycle bin when one is set,
//! kept there for a number of days, or straight away when none is.

use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use kroma::host::{HostCtx, files};
use kroma::primitives::external_subtitles::beside;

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

fn subtitles_of(video: &Path) -> Vec<PathBuf> {
    let folder = video.parent().unwrap_or_else(|| Path::new("."));
    let siblings: Vec<PathBuf> = std::fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.is_file())
        .collect();
    beside(video, &siblings)
        .into_iter()
        .map(|found| found.path)
        .collect()
}

/// Takes a replaced file out of the library.
pub(super) fn retire(host: &dyn HostCtx, path: &Path) -> std::io::Result<Retired> {
    let bin = host.setting_str("acqRecycleBin", "");
    if bin.trim().is_empty() {
        std::fs::remove_file(path)?;
        return Ok(Retired::Deleted);
    }
    let day = kroma_module_sdk::requests::lifecycle::today_ymd();
    let into = Path::new(bin.trim()).join(day);
    std::fs::create_dir_all(&into)?;
    let target = free_name(&into, path);
    move_file(path, &target)?;
    Ok(Retired::Recycled(target))
}

fn free_name(dir: &Path, path: &Path) -> PathBuf {
    let name = path.file_name().map(PathBuf::from).unwrap_or_default();
    let mut target = dir.join(&name);
    let stem = path.file_stem().and_then(OsStr::to_str).unwrap_or("file");
    let ext = path.extension().and_then(OsStr::to_str);
    let mut n = 2;
    while target.exists() {
        let numbered = match ext {
            Some(ext) => format!("{stem} ({n}).{ext}"),
            None => format!("{stem} ({n})"),
        };
        target = dir.join(numbered);
        n += 1;
    }
    target
}

// A rename cannot cross filesystems, and a recycle bin on another disk than the
// library is the common case on a NAS: copy, then remove the original.
fn move_file(from: &Path, to: &Path) -> std::io::Result<()> {
    if std::fs::rename(from, to).is_err() {
        files::copy(from, to).map_err(std::io::Error::other)?;
        std::fs::remove_file(from)?;
    }
    if let Err(e) = touch(to) {
        tracing::warn!(file = %to.display(), "the recycled file kept its old date: {e}");
    }
    Ok(())
}

// Retention counts from the move, and a rename carries the file's own date,
// which is the day it was imported: a file older than the retention would be
// cleared on the next pass.
fn touch(path: &Path) -> std::io::Result<()> {
    std::fs::OpenOptions::new()
        .write(true)
        .open(path)?
        .set_modified(SystemTime::now())
}

/// Clears what has sat in the recycle bin longer than `acqRecycleDays`.
pub fn empty_recycle_bin(host: &dyn HostCtx) -> usize {
    let bin = host.setting_str("acqRecycleBin", "");
    if bin.trim().is_empty() {
        return 0;
    }
    let days = host.setting_i64("acqRecycleDays", 30).max(1) as u64;
    let older_than = SystemTime::now() - Duration::from_secs(days * 24 * 60 * 60);
    let mut removed = 0;
    for entry in walkdir::WalkDir::new(bin.trim())
        .min_depth(1)
        .into_iter()
        .filter_map(Result::ok)
        .filter(|e| e.file_type().is_file())
    {
        let stale = entry
            .metadata()
            .ok()
            .and_then(|m| m.modified().ok())
            .is_some_and(|at| at < older_than);
        if stale && std::fs::remove_file(entry.path()).is_ok() {
            removed += 1;
        }
    }
    removed
}

#[cfg(test)]
mod tests;
