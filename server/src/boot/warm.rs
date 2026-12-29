//! What every request needs from the disk, read through first thing at boot and
//! every ten seconds from then on: the server's own program and the database.
//! While films stream gigabytes through the kernel's cache, a page read less
//! often than the cache turns over is gone, and costs a request a wait for the
//! disk.

mod database;
mod program;

use std::fs::File;
use std::io::{self, Read, Seek};
use std::path::{Path, PathBuf};
use std::time::Duration;

use tokio::sync::watch;
use tokio::time::{Instant, sleep_until, timeout};

use crate::db::MAPPED_BYTES;

const EVERY: Duration = Duration::from_secs(10);
const LONGEST_REST: Duration = Duration::from_secs(60);
const LONGEST_FIRST_PASS: Duration = Duration::from_secs(15);
const RESTS_PER_PASS: u32 = 9;
const CHUNK: usize = 1024 * 1024;

/// Keeps the program this process runs and the database at `path` in the
/// kernel's cache for as long as the server runs (jobs `program.warm` and
/// `database.warm`), from now on, one after the other the first time. Where the
/// machine cannot hold them and each pass reads the disk again, the passes come
/// further apart.
pub fn spawn(path: PathBuf) -> FirstPass {
    let mut program = Kept::by("program.warm", program::pass);
    let mut database = Kept::by("database.warm", move |held| database::pass(&path, held));
    let (passed, first) = watch::channel(false);
    tokio::spawn(async move {
        program.pass().await;
        database.pass().await;
        let _ = passed.send(true);
        tokio::spawn(program.on_a_timer());
        tokio::spawn(database.on_a_timer());
    });
    FirstPass(first)
}

/// The first time the program and the database are read through.
#[derive(Clone)]
pub struct FirstPass(watch::Receiver<bool>);

impl FirstPass {
    #[cfg(test)]
    pub(super) fn read() -> Self {
        Self(watch::channel(true).1)
    }

    /// Resolves once both are in memory, or after a while on a disk too busy
    /// to read them.
    pub async fn over(mut self) {
        let _ = timeout(LONGEST_FIRST_PASS, self.0.wait_for(|over| *over)).await;
    }
}

struct Kept<P> {
    job: &'static str,
    read: P,
    held: Option<File>,
    next: Instant,
}

impl<P> Kept<P>
where
    P: Fn(Option<File>) -> Option<File> + Clone + Send + 'static,
{
    fn by(job: &'static str, read: P) -> Self {
        Self {
            job,
            read,
            held: None,
            next: Instant::now(),
        }
    }

    async fn pass(&mut self) {
        let started = Instant::now();
        let (job, read, held) = (self.job, self.read.clone(), self.held.take());
        let passing = move || kroma_perf::job(job, || read(held));
        self.held = tokio::task::spawn_blocking(passing).await.ok().flatten();
        self.next = Instant::now() + rest_after(started.elapsed());
    }

    async fn on_a_timer(mut self) {
        loop {
            sleep_until(self.next).await;
            self.pass().await;
        }
    }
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
