//! A copy of a database that is whole or absent: written under another name,
//! flushed to the disk, and only then given its own. Its bytes are read and
//! written, never handed to the file system to share: a database that lived on
//! btrfs is in thousands of pieces, and sharing them reads and writes the disk
//! for each one, seconds on hard disks, where the bytes are in memory already.

use std::fs::File;
use std::io::{self, Read, Write};
use std::mem::ManuallyDrop;
use std::path::{Path, PathBuf};

use anyhow::{ensure, Context, Result};
use rusqlite::{Connection, OpenFlags};

use super::prune_snapshots;
use crate::migrate::user_version;
use crate::{journal_of, Statements, JOURNALS};

const CHUNK: usize = 1024 * 1024;

/// Copies the database at `source`, which `original` has open, to `copy` in the
/// same folder, then keeps the newest [`KEPT_SNAPSHOTS`](crate::KEPT_SNAPSHOTS) of
/// its pre-upgrade copies. A copy that fails leaves nothing behind, and a file
/// already at `copy` as it was.
pub fn copy_database(original: &Connection, source: &Path, copy: &Path) -> Result<()> {
    Draft::of(original, source, copy)?.keep()
}

/// A copy that holds the whole database and may not be on the disk yet: it goes by
/// a name of its own until [`keep`](Self::keep) flushed it.
#[must_use = "a draft is not a copy until it is kept"]
#[derive(Debug)]
pub struct Draft {
    source: PathBuf,
    file: PathBuf,
    copy: PathBuf,
    version: u32,
}

impl Draft {
    pub(super) fn of(original: &Connection, source: &Path, copy: &Path) -> Result<Self> {
        let draft = Self {
            source: source.to_path_buf(),
            file: draft_of(source),
            copy: copy.to_path_buf(),
            version: user_version(original)?,
        };
        draft.discard();
        draft.or_nothing(draft.written_from(original))?;
        Ok(draft)
    }

    /// Flushes the copy to the disk and gives it its name, then keeps the newest
    /// [`KEPT_SNAPSHOTS`](crate::KEPT_SNAPSHOTS) of the database. A copy that fails
    /// leaves nothing behind.
    pub fn keep(self) -> Result<()> {
        let named = self
            .flushed()
            .and_then(|()| Ok(std::fs::rename(&self.file, &self.copy)?));
        self.or_nothing(named)?;
        flush_folder_of(&self.copy);
        prune_snapshots(&self.source);
        Ok(())
    }

    // While the write lock is held the log is never started again, so the file and the log are the
    // database as it stands, even where the log is being folded into the file meanwhile.
    fn written_from(&self, original: &Connection) -> Result<()> {
        original.execute_batch("BEGIN IMMEDIATE")?;
        let written = self.written();
        original.execute_batch("ROLLBACK")?;
        Ok(written?)
    }

    // Never closed: a process that closes any handle on a file loses the locks SQLite holds on it.
    fn written(&self) -> io::Result<()> {
        let source = ManuallyDrop::new(File::open(&self.source)?);
        write_out(&source, &self.file)?;
        match File::open(journal_of(&self.source, "-wal")) {
            Ok(log) => write_out(&log, &journal_of(&self.file, "-wal")),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(error),
        }
    }

    // A database that keeps a log puts one beside itself each time it is read, where only its
    // copies belong.
    fn flushed(&self) -> Result<()> {
        let copy = Connection::open_with_flags(&self.file, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
        let mode: String = copy.value("PRAGMA journal_mode = DELETE", [])?;
        let whole = mode == "delete" && user_version(&copy)? == self.version;
        ensure!(whole, "the copy is not the database it was taken from");
        drop(copy);
        Ok(File::open(&self.file)?.sync_all()?)
    }

    fn or_nothing(&self, made: Result<()>) -> Result<()> {
        if made.is_err() {
            self.discard();
        }
        made.with_context(|| format!("{} could not be copied", self.source.display()))
    }

    fn discard(&self) {
        let journals = JOURNALS.iter().map(|suffix| journal_of(&self.file, suffix));
        for file in journals.chain([self.file.clone()]) {
            let _ = std::fs::remove_file(file);
        }
    }
}

fn draft_of(source: &Path) -> PathBuf {
    let mut name = source.file_name().unwrap_or_default().to_os_string();
    name.push(".copying");
    source.with_file_name(name)
}

fn write_out(mut from: &File, to: &Path) -> io::Result<()> {
    let mut copy = File::create_new(to)?;
    crate::private::restrict(to);
    let mut chunk = vec![0; CHUNK];
    loop {
        match from.read(&mut chunk)? {
            0 => return Ok(()),
            read => copy.write_all(&chunk[..read])?,
        }
    }
}

#[cfg(unix)]
fn flush_folder_of(copy: &Path) {
    let _ = copy.parent().map(|folder| File::open(folder)?.sync_all());
}

#[cfg(not(unix))]
fn flush_folder_of(_copy: &Path) {}

#[cfg(test)]
mod tests;
