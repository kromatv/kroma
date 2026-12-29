//! A copy of a database that is whole or absent: made under another name,
//! flushed to the disk, and only then given its own. Where the file system can
//! give the blocks of a file a second name, that is the copy; elsewhere it is
//! written out and read back.

use std::fs::File;
use std::io;
use std::mem::ManuallyDrop;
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
    copy_with(share_blocks, original, (source, copy))
}

type Share = fn(&File, &File) -> io::Result<()>;

fn copy_with(share: Share, original: &Connection, (source, copy): (&Path, &Path)) -> Result<()> {
    let draft = draft_of(source);
    let made = make(share, original, (source, &draft));
    let copied = made.and_then(|()| Ok(std::fs::rename(&draft, copy)?));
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

fn make(share: Share, original: &Connection, (source, draft): (&Path, &Path)) -> Result<()> {
    let _ = std::fs::remove_file(draft);
    let empty = File::create_new(draft)?;
    crate::private::restrict(draft);
    if shared(share, original, (source, &empty)) {
        stands_alone(original, draft)?;
    } else {
        empty.set_len(0)?;
        original.execute("VACUUM INTO ?1", [draft.to_string_lossy()])?;
        reads_back(original, draft)?;
    }
    Ok(File::open(draft)?.sync_all()?)
}

// The log is folded into the file first, and the write lock is held until the file is shared, so
// the file alone is the database as it stands.
fn shared(share: Share, original: &Connection, (source, draft): (&Path, &File)) -> bool {
    let held = original
        .execute_batch("PRAGMA wal_checkpoint(TRUNCATE); BEGIN IMMEDIATE;")
        .is_ok();
    let same = held && has_no_log(source) && share_file(share, source, draft).unwrap_or(false);
    held && original.execute_batch("ROLLBACK").is_ok() && same
}

fn has_no_log(source: &Path) -> bool {
    std::fs::metadata(crate::journal_of(source, "-wal")).map_or(true, |log| log.len() == 0)
}

// Never closed: a process that closes any handle on a file loses the locks SQLite holds on it.
fn share_file(share: Share, source: &Path, draft: &File) -> io::Result<bool> {
    let source = ManuallyDrop::new(File::open(source)?);
    share(&source, draft)?;
    Ok(draft.metadata()?.len() == source.metadata()?.len())
}

#[cfg(target_os = "linux")]
fn share_blocks(from: &File, to: &File) -> io::Result<()> {
    Ok(rustix::fs::ioctl_ficlone(to, from)?)
}

#[cfg(not(target_os = "linux"))]
fn share_blocks(_from: &File, _to: &File) -> io::Result<()> {
    Err(io::ErrorKind::Unsupported.into())
}

// A database that keeps a log puts one beside itself each time it is read, where only its copies
// belong.
fn stands_alone(original: &Connection, draft: &Path) -> Result<()> {
    let copy = opened(draft)?;
    copy.execute_batch("PRAGMA journal_mode = DELETE")?;
    same_version(original, &copy)
}

fn reads_back(original: &Connection, draft: &Path) -> Result<()> {
    let copy = opened(draft)?;
    let verdict = checked(&copy)?;
    let whole = verdict == "ok" || verdict == checked(original)?;
    ensure!(whole, "the copy does not read back whole: {verdict}");
    same_version(original, &copy)
}

fn opened(draft: &Path) -> Result<Connection> {
    Ok(Connection::open_with_flags(draft, OpenFlags::SQLITE_OPEN_READ_WRITE)?)
}

fn same_version(original: &Connection, copy: &Connection) -> Result<()> {
    let as_it_was = user_version(copy)? == user_version(original)?;
    ensure!(as_it_was, "the copy is not at the version it was taken from");
    Ok(())
}

fn checked(conn: &Connection) -> Result<String> {
    Ok(conn.value("PRAGMA quick_check(1)", [])?)
}

#[cfg(unix)]
fn flush_folder_of(copy: &Path) {
    let _ = copy.parent().map(|folder| File::open(folder)?.sync_all());
}

#[cfg(not(unix))]
fn flush_folder_of(_copy: &Path) {}

#[cfg(test)]
mod tests;
