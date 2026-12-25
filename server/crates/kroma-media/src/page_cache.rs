//! Keeping a background pass's reads and writes out of the host's page cache.

use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::Duration;

const EVERY: Duration = Duration::from_secs(2);

/// Held while a pass reads or writes one file from start to end: the pages it
/// leaves in the host's page cache are released every two seconds and once more
/// when this drops, so a whole-file pass does not push the database and the
/// server's own memory out of the cache. Nothing happens off Linux.
pub struct Releasing {
    stop: Option<Sender<()>>,
    thread: Option<JoinHandle<()>>,
}

/// Start releasing `path`'s cached pages. A file that cannot be opened is read
/// as usual and nothing is released.
pub fn release_while_reading(path: &Path) -> Releasing {
    release_every(path, EVERY)
}

/// Start releasing the cached pages of `path` while a pass writes it from start
/// to end, as [`release_while_reading`] does for a read. The file may not exist
/// yet: it is opened once it does.
pub fn release_while_writing(path: &Path) -> Releasing {
    release_written_every(path, EVERY)
}

/// Release once what the host's page cache holds of `path`, a file read from
/// start to end by a program that is not done with it. A file that cannot be
/// opened is left as it is.
pub fn release_read(path: &Path) {
    if let Ok(file) = File::open(path) {
        let _ = release(&file);
    }
}

fn release_every(path: &Path, every: Duration) -> Releasing {
    match File::open(path) {
        Ok(file) => releasing(Target::Open(file), every),
        Err(_) => Releasing { stop: None, thread: None },
    }
}

fn release_written_every(path: &Path, every: Duration) -> Releasing {
    releasing(Target::Awaited(path.to_path_buf()), every)
}

fn releasing(mut target: Target, every: Duration) -> Releasing {
    let (stop, stopped) = mpsc::channel::<()>();
    let thread = thread::Builder::new()
        .name("kroma-page-release".into())
        .spawn(move || {
            while let Err(RecvTimeoutError::Timeout) = stopped.recv_timeout(every) {
                target.release_now();
            }
            target.release_now();
        })
        .ok();
    Releasing {
        stop: Some(stop),
        thread,
    }
}

enum Target {
    Open(File),
    Awaited(PathBuf),
}

impl Target {
    fn release_now(&mut self) {
        if let Self::Awaited(path) = self {
            let Ok(file) = File::open(&*path) else {
                return;
            };
            *self = Self::Open(file);
        }
        if let Self::Open(file) = self {
            let _ = release(file);
        }
    }
}

impl Drop for Releasing {
    fn drop(&mut self) {
        drop(self.stop.take());
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

#[cfg(target_os = "linux")]
fn release(file: &File) -> std::io::Result<()> {
    use std::os::fd::AsRawFd;
    // SAFETY: the descriptor belongs to `file`, which outlives the call, and
    // posix_fadvise reads no memory of ours.
    let failed = unsafe { libc::posix_fadvise(file.as_raw_fd(), 0, 0, libc::POSIX_FADV_DONTNEED) };
    match failed {
        0 => Ok(()),
        code => Err(std::io::Error::from_raw_os_error(code)),
    }
}

#[cfg(not(target_os = "linux"))]
fn release(_file: &File) -> std::io::Result<()> {
    Ok(())
}

#[cfg(all(test, target_os = "linux"))]
pub(crate) mod testing;
#[cfg(test)]
mod tests;
