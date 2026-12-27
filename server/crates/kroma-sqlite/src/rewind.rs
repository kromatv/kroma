//! Going back to the copy a database was upgraded from, for a build that cannot
//! read what a later one made of it.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use anyhow::{ensure, Context, Result};
use rusqlite::backup::{Backup, StepResult};
use rusqlite::{Connection, OpenFlags};

use crate::{open_owned, user_version};

const COPY: &str = "pre-v";
const SET_ASIDE: &str = "at-v";
const LOCK_WAIT: Duration = Duration::from_secs(10);
const EVERY_PAGE: i32 = -1;

/// A copy [`migrate`](crate::migrate) made of a database before upgrading it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EarlierCopy {
    pub file: PathBuf,
    /// The schema version it was copied at.
    pub version: u32,
    pub taken_at: Option<SystemTime>,
}

/// The schema version the database at `path` holds, `None` when there is none.
pub fn version_of(path: &Path) -> Result<Option<u32>> {
    if !path.try_exists()? {
        return Ok(None);
    }
    user_version(&open_owned(path)?).map(Some)
}

/// The newest copy of the database at `path` that a build knowing its schema up
/// to `readable` opens.
pub fn earlier_copy(path: &Path, readable: u32) -> Option<EarlierCopy> {
    numbered(path, COPY)
        .into_iter()
        .filter(|(version, _)| *version <= readable)
        .max_by_key(|(version, _)| *version)
        .map(|(version, file)| EarlierCopy {
            taken_at: file.metadata().and_then(|meta| meta.modified()).ok(),
            file,
            version,
        })
}

/// Puts the database at `path` back to its [`earlier_copy`] and answers the
/// version it went back to, or `None`, with nothing changed, when no copy is old
/// enough.
///
/// What it held until now is first kept whole beside it, as
/// `<file>.at-v<its version>`, in place of what an earlier call kept.
pub fn rewind(path: &Path, readable: u32) -> Result<Option<u32>> {
    let Some(copy) = earlier_copy(path, readable) else {
        return Ok(None);
    };
    replace(path, &opened(&copy.file, copy.version)?)?;
    Ok(Some(copy.version))
}

/// Empties the database at `path`, for a build that reads none of its copies.
/// What it held is kept beside it, the way [`rewind`] keeps it.
pub fn start_over(path: &Path) -> Result<()> {
    replace(path, &Connection::open_in_memory()?)
}

/// Undoes a [`rewind`] or a [`start_over`]: the database at `path` holds again
/// what was kept of it at `version`.
pub fn bring_back(path: &Path, version: u32) -> Result<()> {
    let kept = path.with_added_extension(format!("{SET_ASIDE}{version}"));
    restore(&opened(&kept, version)?, &mut open_owned(path)?)
        .with_context(|| format!("put {} back to {}", path.display(), kept.display()))
}

fn replace(path: &Path, earlier: &Connection) -> Result<()> {
    let mut current = open_owned(path)?;
    set_aside(&current, path)?;
    restore(earlier, &mut current).with_context(|| format!("replace {}", path.display()))
}

fn set_aside(current: &Connection, path: &Path) -> Result<()> {
    let kept = path.with_added_extension(format!("{SET_ASIDE}{}", user_version(current)?));
    let _ = std::fs::remove_file(&kept);
    current
        .execute("VACUUM INTO ?1", [kept.to_string_lossy()])
        .with_context(|| format!("keep {} as {}", path.display(), kept.display()))?;
    crate::private::restrict(&kept);
    for (_, stale) in numbered(path, SET_ASIDE) {
        if stale != kept {
            let _ = std::fs::remove_file(stale);
        }
    }
    Ok(())
}

fn opened(copy: &Path, version: u32) -> Result<Connection> {
    let conn = Connection::open_with_flags(
        copy,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .with_context(|| format!("open {}", copy.display()))?;
    let found = user_version(&conn)?;
    ensure!(
        found == version,
        "{} is at schema version {found}",
        copy.display()
    );
    Ok(conn)
}

fn restore(earlier: &Connection, current: &mut Connection) -> Result<()> {
    current.busy_timeout(LOCK_WAIT)?;
    let copied = Backup::new(earlier, current)?.step(EVERY_PAGE)?;
    ensure!(copied == StepResult::Done, "the database stayed in use");
    Ok(())
}

fn numbered(path: &Path, marker: &str) -> Vec<(u32, PathBuf)> {
    let prefix = format!(
        "{}.{marker}",
        path.file_name().unwrap_or_default().to_string_lossy()
    );
    let Some(Ok(entries)) = path.parent().map(std::fs::read_dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name();
            let version = name.to_str()?.strip_prefix(&prefix)?.parse().ok()?;
            Some((version, entry.path()))
        })
        .collect()
}

#[cfg(test)]
mod tests;
