//! What every request needs from the disk, read through every ten seconds: the
//! database and the server's own program. While films stream gigabytes through
//! the kernel's cache, a page read less often than the cache turns over is gone,
//! and costs a request a wait for the disk.

mod database;
mod program;

use std::fs::File;
use std::io::{self, Read, Seek};
use std::path::{Path, PathBuf};
use std::time::Duration;

use tokio::time::{sleep_until, Instant};

use crate::db::MAPPED_BYTES;

const EVERY: Duration = Duration::from_secs(10);
const LONGEST_REST: Duration = Duration::from_secs(60);
const RESTS_PER_PASS: u32 = 9;
const CHUNK: usize = 1024 * 1024;

/// Keeps the database at `path` and the program this process runs in the
/// kernel's cache for as long as the server runs (jobs `database.warm` and
/// `program.warm`), from one period after boot. Where the machine cannot hold
/// them and each pass reads the disk again, the passes come further apart.
pub fn spawn(path: PathBuf) {
    on_a_timer("database.warm", move |held| database::pass(&path, held));
    on_a_timer("program.warm", program::pass);
}

fn on_a_timer<P>(job: &'static str, pass: P)
where
    P: Fn(Option<File>) -> Option<File> + Clone + Send + 'static,
{
    let mut next = Instant::now() + EVERY;
    tokio::spawn(async move {
        let mut held = None;
        loop {
            sleep_until(next).await;
            let started = Instant::now();
            let (pass, kept) = (pass.clone(), held.take());
            let passing = move || kroma_perf::job(job, || pass(kept));
            held = tokio::task::spawn_blocking(passing).await.ok().flatten();
            next = Instant::now() + rest_after(started.elapsed());
        }
    });
}

fn rest_after(pass: Duration) -> Duration {
    pass.saturating_mul(RESTS_PER_PASS)
        .clamp(EVERY, LONGEST_REST)
}

fn told<T>(path: &Path, read: io::Result<T>) -> Option<T> {
    read.inspect_err(|error| {
        tracing::debug!(%error, path = %path.display(), "the file could not be read through");
    })
    .ok()
}

fn read_through(mut file: &File) -> io::Result<u64> {
    file.rewind()?;
    let mut mapped = file.take(MAPPED_BYTES);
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
