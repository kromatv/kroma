//! Every minute the database file and its write-ahead log are read through once,
//! so the pages a request needs are still in the kernel's cache after other
//! programs on the machine streamed gigabytes of media through it. The database
//! file stays open from one pass to the next: closing it would drop the lock
//! SQLite holds on it for the whole process.

use std::fs::File;
use std::io::{self, Read, Seek};
use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::db::{journal_of, MAPPED_BYTES};

const EVERY: Duration = Duration::from_secs(60);
const CHUNK: usize = 1024 * 1024;

/// Reads the database at `path` through on a timer for as long as the server
/// runs, the first time one period after boot, up to the bytes each connection
/// maps.
pub fn spawn(path: PathBuf) {
    let first = tokio::time::Instant::now() + EVERY;
    tokio::spawn(async move {
        let mut every = tokio::time::interval_at(first, EVERY);
        let mut database = None;
        loop {
            every.tick().await;
            let (path, held) = (path.clone(), database.take());
            let pass = move || kroma_perf::job("database.warm", || warm(&path, held));
            let passed = tokio::task::spawn_blocking(pass).await.ok().flatten();
            database = passed.map(Passed::keep);
        }
    });
}

struct Passed {
    database: File,
    read: u64,
}

impl Passed {
    fn keep(self) -> File {
        tracing::trace!(bytes = self.read, "the database was read through");
        self.database
    }
}

fn warm(path: &Path, held: Option<File>) -> Option<Passed> {
    let database = told(path, held.map_or_else(|| File::open(path), Ok))?;
    let log = journal_of(path, "-wal");
    let in_database = told(path, read_through(&database, MAPPED_BYTES));
    let in_log = told(&log, File::open(&log).and_then(|log| read_through(&log, MAPPED_BYTES)));
    let read = in_database.unwrap_or_default() + in_log.unwrap_or_default();
    Some(Passed { database, read })
}

fn told<T>(path: &Path, read: io::Result<T>) -> Option<T> {
    read.inspect_err(|error| {
        tracing::debug!(%error, path = %path.display(), "the file could not be read through");
    })
    .ok()
}

fn read_through(mut file: &File, limit: u64) -> io::Result<u64> {
    file.rewind()?;
    let mut mapped = file.take(limit);
    let mut chunk = vec![0; CHUNK];
    let mut read = 0;
    loop {
        match mapped.read(&mut chunk)? {
            0 => return Ok(read),
            n => read += n as u64,
        }
    }
}

#[cfg(test)]
mod tests;
