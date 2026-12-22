use std::cell::Cell;
use std::ffi::c_int;
use std::iter;
use std::ptr;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, LazyLock};
use std::thread;

use rusqlite::hooks::Wal;
use rusqlite::{ffi, Connection};

use super::Pool;

const BEHIND_EVERY_PAGES: i32 = 1_000;
const IN_THE_COMMIT_AT_PAGES: i32 = 10_000;
const PASSES_AT_MOST: usize = 8;

static BEHIND: LazyLock<Option<Sender<Pool>>> = LazyLock::new(start);

thread_local! {
    static LOGGED: Cell<Option<i32>> = const { Cell::new(None) };
}

#[derive(Default)]
pub(crate) struct Log {
    asked_at: AtomicI32,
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
}

pub(super) fn committed(wal: &Wal, pages: i32) {
    LOGGED.set(Some(pages));
    if full(pages) {
        let _ = wal.checkpoint();
    }
}

fn full(pages: i32) -> bool {
    pages >= IN_THE_COMMIT_AT_PAGES
}

pub(super) fn returned(pool: &Pool) {
    if LOGGED.take().is_some_and(|pages| pool.log.due(pages)) {
        ask(pool);
    }
}

fn ask(pool: &Pool) {
    if let Some(behind) = BEHIND.as_ref() {
        let _ = behind.send(Arc::clone(pool));
    }
}

fn start() -> Option<Sender<Pool>> {
    let (behind, asked) = channel();
    let started = thread::Builder::new()
        .name("kroma-wal".into())
        .spawn(move || fold_each(&asked));
    match started {
        Ok(_) => Some(behind),
        Err(error) => {
            tracing::warn!(%error, "the write-ahead log is folded back in the commits that fill it");
            None
        }
    }
}

fn fold_each(asked: &Receiver<Pool>) {
    for pool in asked {
        fold(&pool);
    }
}

fn fold(pool: &Pool) {
    let Ok(conn) = pool.get() else { return };
    let mut folded = None;
    for pages in iter::repeat_with(|| pass(&conn)).take(PASSES_AT_MOST) {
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
