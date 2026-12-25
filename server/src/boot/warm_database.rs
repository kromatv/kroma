//! Every ten seconds the database file and its write-ahead log are read through
//! once, so the pages a request needs are still in the kernel's cache while films
//! stream gigabytes through it: a page read less often than the cache turns over
//! is gone, and costs a request a wait for the disk. The database file stays open
//! from one pass to the next: closing it would drop the lock SQLite holds on it
//! for the whole process.

use std::fs::File;
use std::io::{self, Read, Seek};
use std::path::{Path, PathBuf};
use std::time::Duration;

use tokio::time::{sleep_until, Instant};

use crate::db::{journal_of, MAPPED_BYTES};

const EVERY: Duration = Duration::from_secs(10);
const LONGEST_REST: Duration = Duration::from_secs(60);
const RESTS_PER_PASS: u32 = 9;
const CHUNK: usize = 1024 * 1024;

/// Reads the database at `path` through on a timer for as long as the server
/// runs, the first time one period after boot, up to the bytes each connection
/// maps. Where the machine cannot hold it and each pass reads the disk again,
/// the passes come further apart.
pub fn spawn(path: PathBuf) {
    let mut next = Instant::now() + EVERY;
    tokio::spawn(async move {
        let mut database = None;
        loop {
            sleep_until(next).await;
            let started = Instant::now();
            let (path, held) = (path.clone(), database.take());
            let pass = move || kroma_perf::job("database.warm", || warm(&path, held));
            let passed = tokio::task::spawn_blocking(pass).await.ok().flatten();
            database = passed.map(Passed::keep);
            next = Instant::now() + rest_after(started.elapsed());
        }
    });
}

fn rest_after(pass: Duration) -> Duration {
    pass.saturating_mul(RESTS_PER_PASS).clamp(EVERY, LONGEST_REST)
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
