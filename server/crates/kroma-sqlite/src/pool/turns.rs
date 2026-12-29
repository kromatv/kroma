use std::cell::Cell;
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError, Weak};
use std::thread;
use std::time::{Duration, Instant};

use anyhow::{Context, Result};
use rusqlite::hooks::Wal;
use rusqlite::{Connection, ErrorCode};

use super::{checkpoint, PoolInner};

const PATIENCE: Duration = Duration::from_secs(30);
const RETRY_EVERY: Duration = Duration::from_millis(4);
const WAITER_GONE_AFTER: Duration = Duration::from_millis(10);
const GIVE_WAY_AT_MOST: Duration = Duration::from_millis(30);
const GIVE_WAY_STEP: Duration = Duration::from_millis(1);

static LAST_WAIT: Mutex<Option<Instant>> = Mutex::new(None);
static COMMITS: Mutex<u64> = Mutex::new(0);
static COMMITTED: Condvar = Condvar::new();

thread_local! {
    static WAIT_STARTED: Cell<Option<Instant>> = const { Cell::new(None) };
    static COMMITTING: Cell<Option<Weak<PoolInner>>> = const { Cell::new(None) };
}

pub(super) fn take_turns(conn: &mut Connection, pool: Weak<PoolInner>) -> Result<()> {
    conn.busy_handler(Some(wait_for_turn))
        .context("install the write lock wait")?;
    let committing = move || {
        COMMITTING.set(Some(Weak::clone(&pool)));
        false
    };
    conn.commit_hook(Some(committing))
        .context("install the commit watch")?;
    conn.wal_hook(Some(after_commit))
        .context("install the log watch")
}

pub(crate) fn until_free(run: impl Fn() -> rusqlite::Result<()>) -> rusqlite::Result<()> {
    let began = Instant::now();
    loop {
        let done = run();
        let busy = matches!(&done, Err(error) if error.sqlite_error_code() == Some(ErrorCode::DatabaseBusy));
        match next_wait(began.elapsed()).filter(|_| busy) {
            Some(wait) => thread::sleep(wait),
            None => return done,
        }
    }
}

fn wait_for_turn(count: i32) -> bool {
    let now = Instant::now();
    if count == 0 {
        WAIT_STARTED.set(Some(now));
    }
    let started = WAIT_STARTED.get().unwrap_or(now);
    match next_wait(now.duration_since(started)) {
        Some(wait) => {
            wait_for_commit(wait);
            true
        }
        None => false,
    }
}

fn next_wait(waited: Duration) -> Option<Duration> {
    PATIENCE
        .checked_sub(waited)
        .filter(|left| !left.is_zero())
        .map(|left| left.min(RETRY_EVERY))
}

fn wait_for_commit(at_most: Duration) {
    *held(&LAST_WAIT) = Some(Instant::now());
    let commits = held(&COMMITS);
    let seen = *commits;
    let _ = COMMITTED
        .wait_timeout_while(commits, at_most, |now| *now == seen)
        .unwrap_or_else(PoisonError::into_inner);
}

fn after_commit(wal: &mut Wal, pages: i32) -> rusqlite::Result<()> {
    *held(&COMMITS) += 1;
    COMMITTED.notify_all();
    if let Some(pool) = COMMITTING.take().and_then(|pool| pool.upgrade()) {
        checkpoint::committed(&pool, wal, pages);
    }
    give_way();
    Ok(())
}

fn give_way() {
    let until = Instant::now() + GIVE_WAY_AT_MOST;
    while is_waiting(*held(&LAST_WAIT)) && Instant::now() < until {
        thread::sleep(GIVE_WAY_STEP);
    }
}

fn is_waiting(last_wait: Option<Instant>) -> bool {
    last_wait.is_some_and(|at| at.elapsed() < WAITER_GONE_AFTER)
}

fn held<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;
