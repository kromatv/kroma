//! The database file and its write-ahead log, up to the bytes each connection
//! maps. The database file stays open from one pass to the next: closing it
//! would drop the lock SQLite holds on it for the whole process.

use std::fs::File;
use std::path::Path;

use super::{read_through, told};
use crate::db::journal_of;

struct Passed {
    database: File,
    read: u64,
}

pub(super) fn pass(path: &Path, held: Option<File>) -> Option<File> {
    let passed = warm(path, held)?;
    tracing::trace!(bytes = passed.read, "the database was read through");
    Some(passed.database)
}

fn warm(path: &Path, held: Option<File>) -> Option<Passed> {
    let database = told(path, held.map_or_else(|| File::open(path), Ok))?;
    let log = journal_of(path, "-wal");
    let in_database = told(path, read_through(&database));
    let in_log = told(&log, File::open(&log).and_then(|log| read_through(&log)));
    let read = in_database.unwrap_or_default() + in_log.unwrap_or_default();
    Some(Passed { database, read })
}

#[cfg(test)]
mod tests;
