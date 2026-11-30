//! Keeping a background pass's reads out of the host's page cache.

use std::fs::File;
use std::path::Path;
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::Duration;

const EVERY: Duration = Duration::from_secs(2);

/// Held while a pass reads `path` once from start to end: the pages it leaves
/// in the host's page cache are released every two seconds and once more when
/// this drops, so a whole-file read does not push the database and the server's
/// own memory out of the cache. Nothing happens off Linux.
pub struct Releasing {
    stop: Option<Sender<()>>,
    thread: Option<JoinHandle<()>>,
}

/// Start releasing `path`'s cached pages. A file that cannot be opened is read
/// as usual and nothing is released.
pub fn release_while_reading(path: &Path) -> Releasing {
    release_every(path, EVERY)
}

fn release_every(path: &Path, every: Duration) -> Releasing {
    let Ok(file) = File::open(path) else {
        return Releasing { stop: None, thread: None };
    };
    let (stop, stopped) = mpsc::channel::<()>();
    let thread = thread::Builder::new()
        .name("kroma-page-release".into())
        .spawn(move || {
            while let Err(RecvTimeoutError::Timeout) = stopped.recv_timeout(every) {
                let _ = release(&file);
            }
            let _ = release(&file);
        })
        .ok();
    Releasing {
        stop: Some(stop),
        thread,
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

#[cfg(test)]
mod tests;
