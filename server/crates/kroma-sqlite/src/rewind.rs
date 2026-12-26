//! Going back to the copy a database was upgraded from, for a build that cannot
//! read what a later one made of it.

use std::path::{Path, PathBuf};
use std::time::Duration;

use anyhow::{ensure, Context, Result};
use rusqlite::backup::{Backup, StepResult};
use rusqlite::{Connection, OpenFlags};

use crate::{open_owned, user_version};

const COPY: &str = ".pre-v";
const SET_ASIDE: &str = ".at-v";
const LOCK_WAIT: Duration = Duration::from_secs(10);
const EVERY_PAGE: i32 = -1;

/// A copy [`migrate`](crate::migrate) made of a database before upgrading it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EarlierCopy {
    pub file: PathBuf,
    /// The schema version it was copied at.
    pub version: u32,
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
        .map(|(version, file)| EarlierCopy { file, version })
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
    let earlier = opened(&copy).with_context(|| format!("read {}", copy.file.display()))?;
    let mut current = open_owned(path)?;
    set_aside(&current, path)?;
    restore(&earlier, &mut current)
        .with_context(|| format!("put {} back to {}", path.display(), copy.file.display()))?;
    Ok(Some(copy.version))
}

fn set_aside(current: &Connection, path: &Path) -> Result<()> {
    let kept = beside(path, SET_ASIDE, user_version(current)?);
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

fn opened(copy: &EarlierCopy) -> Result<Connection> {
    let conn = Connection::open_with_flags(
        &copy.file,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )?;
    let found = user_version(&conn)?;
    ensure!(found == copy.version, "it is at schema version {found}");
    Ok(conn)
}

fn restore(earlier: &Connection, current: &mut Connection) -> Result<()> {
    current.busy_timeout(LOCK_WAIT)?;
    let copied = Backup::new(earlier, current)?.step(EVERY_PAGE)?;
    ensure!(copied == StepResult::Done, "the database stayed in use");
    Ok(())
}

fn beside(path: &Path, marker: &str, version: u32) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(format!("{marker}{version}"));
    path.with_file_name(name)
}

fn numbered(path: &Path, marker: &str) -> Vec<(u32, PathBuf)> {
    let prefix = format!(
        "{}{marker}",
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
