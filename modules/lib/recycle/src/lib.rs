//! The recycle bin an admin chose for the whole server. A file taken out of the
//! library waits there, under the day it left, for a number of days.

use std::ffi::OsStr;
use std::io;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use kroma_module_host::{files, HostCtx};
use kroma_primitives::external_subtitles::{beside, SUBTITLE_FOLDERS};
use kroma_primitives::now_iso8601;

const FOLDER: &str = "acqRecycleBin";
const DAYS: &str = "acqRecycleDays";
const DEFAULT_DAYS: i64 = 30;
const SECS_A_DAY: u64 = 24 * 60 * 60;

/// The folder a removed file waits in, and for how many days.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bin {
    folder: PathBuf,
    days: u64,
}

impl Bin {
    /// The bin the settings name, `None` when no folder is chosen.
    pub fn chosen(host: &dyn HostCtx) -> Option<Bin> {
        let folder = host.setting_str(FOLDER, "");
        (!folder.trim().is_empty()).then(|| Bin {
            folder: PathBuf::from(folder.trim()),
            days: days_kept(host),
        })
    }

    /// The folder an admin chose.
    pub fn folder(&self) -> &Path {
        &self.folder
    }

    /// How many days a file waits before it is deleted.
    pub fn days(&self) -> u64 {
        self.days
    }

    /// Moves `file` into the bin and answers where it is now. A name already
    /// taken that day is numbered.
    pub fn take(&self, file: &Path) -> io::Result<PathBuf> {
        let day = self.folder.join(today());
        std::fs::create_dir_all(&day)?;
        let to = free_name(&day, file);
        move_file(file, &to)?;
        Ok(to)
    }

    /// Deletes what has waited longer than the bin keeps it, and answers how
    /// many files went. Only a folder named after a day is read, so a bin that
    /// also holds something else never loses it.
    pub fn clear(&self) -> usize {
        entries(&self.folder)
            .filter(|path| path.file_name().and_then(OsStr::to_str).is_some_and(is_day))
            .flat_map(|day| entries(&day))
            .filter(|path| days_waited(path).is_some_and(|days| days >= self.days))
            .filter(|path| std::fs::remove_file(path).is_ok())
            .count()
    }
}

/// How many days a file waits in the bin, whether one is chosen or not.
pub fn days_kept(host: &dyn HostCtx) -> u64 {
    host.setting_i64(DAYS, DEFAULT_DAYS).max(1).unsigned_abs()
}

/// Moves `file`, which waits in a bin, back to `home`, whose folder is made
/// again if it is gone. A file that took its place in the meantime is left
/// alone, and this fails.
pub fn put_back(file: &Path, home: &Path) -> io::Result<()> {
    if home.exists() {
        return Err(io::ErrorKind::AlreadyExists.into());
    }
    if let Some(folder) = home.parent() {
        std::fs::create_dir_all(folder)?;
    }
    relocate(file, home)
}

/// The subtitle files beside `video` that carry its name.
pub fn subtitles_of(video: &Path) -> Vec<PathBuf> {
    named_after(video, around(video))
}

/// Every subtitle file the player offers with `video`: the ones beside it, and
/// the ones a release keeps in a folder of their own, such as `Subs/`.
pub fn every_subtitle_of(video: &Path) -> Vec<PathBuf> {
    named_after(video, around(video).flat_map(opened_if_for_subtitles))
}

fn around(video: &Path) -> impl Iterator<Item = PathBuf> + '_ {
    video.parent().into_iter().flat_map(entries)
}

fn named_after(video: &Path, files: impl Iterator<Item = PathBuf>) -> Vec<PathBuf> {
    let files: Vec<PathBuf> = files.filter(|path| path.is_file()).collect();
    beside(video, &files)
        .into_iter()
        .map(|found| found.path)
        .collect()
}

fn opened_if_for_subtitles(path: PathBuf) -> Vec<PathBuf> {
    let name = path.file_name().and_then(OsStr::to_str).unwrap_or_default();
    if !path.is_dir() || !SUBTITLE_FOLDERS.contains(&name.to_lowercase().as_str()) {
        return vec![path];
    }
    entries(&path)
        .flat_map(|inside| match inside.is_dir() {
            true => entries(&inside).collect(),
            false => vec![inside],
        })
        .collect()
}

fn entries(folder: &Path) -> impl Iterator<Item = PathBuf> {
    std::fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
}

fn today() -> String {
    now_iso8601().chars().take(10).collect()
}

fn is_day(name: &str) -> bool {
    name.len() == 10
        && name.bytes().enumerate().all(|(at, byte)| match at {
            4 | 7 => byte == b'-',
            _ => byte.is_ascii_digit(),
        })
}

fn days_waited(path: &Path) -> Option<u64> {
    let file = std::fs::symlink_metadata(path)
        .ok()
        .filter(std::fs::Metadata::is_file)?;
    let waited = SystemTime::now().duration_since(file.modified().ok()?);
    Some(waited.ok()?.as_secs() / SECS_A_DAY)
}

fn free_name(dir: &Path, file: &Path) -> PathBuf {
    let stem = file.file_stem().and_then(OsStr::to_str).unwrap_or("file");
    let ext = file.extension().and_then(OsStr::to_str);
    let numbered = |n: u32| match ext {
        Some(ext) => format!("{stem} ({n}).{ext}"),
        None => format!("{stem} ({n})"),
    };
    let mut target = dir.join(file.file_name().unwrap_or_default());
    let mut n = 2;
    while target.exists() {
        target = dir.join(numbered(n));
        n += 1;
    }
    target
}

// A rename cannot cross filesystems, and a recycle bin on another disk than the
// library is the common case on a NAS: copy, then remove the original.
fn relocate(from: &Path, to: &Path) -> io::Result<()> {
    if std::fs::rename(from, to).is_err() {
        files::copy(from, to).map_err(|why| {
            let _ = std::fs::remove_file(to);
            io::Error::other(why)
        })?;
        std::fs::remove_file(from)?;
    }
    Ok(())
}

fn move_file(from: &Path, to: &Path) -> io::Result<()> {
    relocate(from, to)?;
    if let Err(e) = touch(to) {
        tracing::warn!(file = %to.display(), "the recycled file kept its old date: {e}");
    }
    Ok(())
}

// Retention counts from the move, and a rename carries the file's own date,
// which is the day it was imported: a file older than the retention would be
// cleared on the next pass.
fn touch(path: &Path) -> io::Result<()> {
    std::fs::OpenOptions::new()
        .write(true)
        .open(path)?
        .set_modified(SystemTime::now())
}

#[cfg(test)]
mod tests;
