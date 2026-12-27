//! A copy of a database that is whole or absent: written under another name,
//! read back, flushed to the disk, and only then given its own.

use std::fs::File;
use std::path::{Path, PathBuf};

use anyhow::{ensure, Context, Result};
use rusqlite::{Connection, OpenFlags};

use super::prune_snapshots;
use crate::migrate::user_version;
use crate::Statements;

/// Copies the database at `source`, which `original` has open, to `copy` in the
/// same folder, then keeps the newest [`KEPT_SNAPSHOTS`](crate::KEPT_SNAPSHOTS) of
/// its pre-upgrade copies. A copy that fails leaves nothing behind, and a file
/// already at `copy` as it was.
pub fn copy_database(original: &Connection, source: &Path, copy: &Path) -> Result<()> {
    let draft = draft_of(source);
    let copied = write(original, &draft).and_then(|()| Ok(std::fs::rename(&draft, copy)?));
    if copied.is_err() {
        let _ = std::fs::remove_file(&draft);
        return copied.with_context(|| format!("{} could not be copied", source.display()));
    }
    flush_folder_of(copy);
    prune_snapshots(source);
    Ok(())
}

fn draft_of(source: &Path) -> PathBuf {
    let mut name = source.file_name().unwrap_or_default().to_os_string();
    name.push(".copying");
    source.with_file_name(name)
}

fn write(original: &Connection, draft: &Path) -> Result<()> {
    let _ = std::fs::remove_file(draft);
    File::create_new(draft)?;
    crate::private::restrict(draft);
    original.execute("VACUUM INTO ?1", [draft.to_string_lossy()])?;
    reads_back(original, draft)?;
    Ok(File::open(draft)?.sync_all()?)
}

fn reads_back(original: &Connection, draft: &Path) -> Result<()> {
    let copy = Connection::open_with_flags(draft, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    let verdict = checked(&copy)?;
    ensure!(
        verdict == "ok" || verdict == checked(original)?,
        "the copy does not read back whole: {verdict}"
    );
    ensure!(
        user_version(&copy)? == user_version(original)?,
        "the copy is not at the version it was taken from"
    );
    Ok(())
}

fn checked(conn: &Connection) -> Result<String> {
    Ok(conn.value("PRAGMA quick_check(1)", [])?)
}

#[cfg(unix)]
fn flush_folder_of(copy: &Path) {
    if let Some(Ok(folder)) = copy.parent().map(File::open) {
        let _ = folder.sync_all();
    }
}

#[cfg(not(unix))]
fn flush_folder_of(_copy: &Path) {}

#[cfg(test)]
mod tests;
