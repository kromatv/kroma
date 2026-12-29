//! What a program writes, let go from the host's page cache each time it has
//! written 256 MiB more. A download would otherwise fill the machine's memory
//! with a film nobody reads, and push out the database and the server that
//! answer every request. Nothing happens off Linux.

use std::path::PathBuf;
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::time::{Duration, SystemTime};

use kroma_media::page_cache::release_read;

const LOOK_EVERY: Duration = Duration::from_secs(2);
const RELEASE_AFTER: u64 = 256 * 1024 * 1024;

pub(super) struct Releasing {
    _stop: Sender<()>,
}

pub(super) fn released(pid: u32) -> Releasing {
    follow(Writer::of(pid, RELEASE_AFTER), LOOK_EVERY)
}

fn follow(mut writer: Writer, every: Duration) -> Releasing {
    let (stop, stopped) = mpsc::channel();
    std::thread::spawn(move || {
        while let Err(RecvTimeoutError::Timeout) = stopped.recv_timeout(every) {
            if writer.release().is_none() {
                break;
            }
        }
    });
    Releasing { _stop: stop }
}

struct Writer {
    pid: u32,
    release_after: u64,
    released_at: u64,
    since: SystemTime,
}

impl Writer {
    fn of(pid: u32, release_after: u64) -> Self {
        Self { pid, release_after, released_at: 0, since: SystemTime::now() }
    }

    fn release(&mut self) -> Option<()> {
        let written = written(self.pid)?;
        if written.saturating_sub(self.released_at) < self.release_after {
            return Some(());
        }
        self.released_at = written;
        let since = std::mem::replace(&mut self.since, SystemTime::now());
        written_since(self.pid, since).for_each(|open| release_read(&open));
        Some(())
    }
}

fn written(pid: u32) -> Option<u64> {
    let counts = std::fs::read_to_string(format!("/proc/{pid}/io")).ok()?;
    let count = counts.lines().find_map(|line| line.strip_prefix("write_bytes: "))?;
    count.parse().ok()
}

fn written_since(pid: u32, since: SystemTime) -> impl Iterator<Item = PathBuf> {
    let open = std::fs::read_dir(format!("/proc/{pid}/fd")).into_iter().flatten().flatten();
    open.map(|entry| entry.path()).filter(move |open| {
        std::fs::metadata(open).is_ok_and(|file| {
            file.is_file() && file.modified().is_ok_and(|written| written >= since)
        })
    })
}

#[cfg(all(test, target_os = "linux"))]
mod tests;
