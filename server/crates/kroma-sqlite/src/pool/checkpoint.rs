use std::ffi::c_int;
use std::iter;
use std::ptr;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, LazyLock, Mutex, PoisonError};
use std::thread;

use rusqlite::hooks::Wal;
use rusqlite::{ffi, Connection};

use super::Pool;

const BEHIND_EVERY_PAGES: i32 = 1_000;
const IN_THE_COMMIT_AT_PAGES: i32 = 10_000;
const PASSES_AT_MOST: usize = 8;

static BEHIND: LazyLock<Sender<Pool>> = LazyLock::new(start);

#[derive(Default)]
pub(crate) struct Log {
    asked_at: AtomicI32,
    folding: Mutex<()>,
}

impl Log {
    fn due(&self, pages: i32) -> bool {
        let asked = self.asked_at.load(Ordering::Relaxed);
        let since = if pages < asked { 0 } else { asked };
        let due = pages - since >= BEHIND_EVERY_PAGES;
        self.asked_at
            .store(if due { pages } else { since }, Ordering::Relaxed);
        due
    }

    fn alone<T>(&self, fold: impl FnOnce() -> T) -> T {
        let _folding = self.folding.lock().unwrap_or_else(PoisonError::into_inner);
        fold()
    }
}

pub(super) fn committed(pool: &Pool, wal: &Wal, pages: i32) {
    if pool.log.due(pages) {
        let _ = BEHIND.send(Arc::clone(pool));
    }
    if full(pages) {
        let _ = pool.log.alone(|| wal.checkpoint());
    }
}

fn full(pages: i32) -> bool {
    pages >= IN_THE_COMMIT_AT_PAGES
}

fn start() -> Sender<Pool> {
    let (behind, asked) = channel();
    let started = thread::Builder::new()
        .name("kroma-wal".into())
        .spawn(move || fold_each(&asked));
    if let Err(error) = started {
        tracing::warn!(%error, "the write-ahead log is folded back in the commits that fill it");
    }
    behind
}

fn fold_each(asked: &Receiver<Pool>) {
    for pool in asked {
        fold(&pool);
    }
}

fn fold(pool: &Pool) {
    let Ok(conn) = pool.get() else { return };
    let once = || pool.log.alone(|| pass(&conn));
    let mut folded = None;
    for pages in iter::repeat_with(once).take(PASSES_AT_MOST) {
        if folded.replace(pages) == Some(pages) {
            return;
        }
    }
}

fn pass(conn: &Connection) -> i32 {
    let mut logged = c_int::default();
    // SAFETY: the handle is the open connection's own, held for the whole call,
    // and SQLite takes a null name for every database and a null counter.
    unsafe {
        ffi::sqlite3_wal_checkpoint_v2(
            conn.handle(),
            ptr::null(),
            ffi::SQLITE_CHECKPOINT_PASSIVE,
            &raw mut logged,
            ptr::null_mut(),
        );
    }
    logged
}

#[cfg(test)]
mod tests;
