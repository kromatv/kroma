use std::cell::Cell;
use std::thread;
use std::time::{Duration, Instant};

use rusqlite::{ffi, TransactionBehavior};

use crate::testing::{temp_pool, TempPool};

fn pool_with_table(tag: &str) -> TempPool {
    let pool = temp_pool(tag);
    pool.get()
        .unwrap()
        .execute_batch("CREATE TABLE t (n INTEGER, payload BLOB)")
        .unwrap();
    pool
}

fn write_back_to_back(pool: crate::Pool, for_how_long: Duration) -> thread::JoinHandle<()> {
    thread::spawn(move || {
        let mut conn = pool.get().unwrap();
        let until = Instant::now() + for_how_long;
        while Instant::now() < until {
            let tx = conn
                .transaction_with_behavior(TransactionBehavior::Immediate)
                .unwrap();
            tx.execute("INSERT INTO t (n) VALUES (1)", []).unwrap();
            thread::sleep(Duration::from_millis(5));
            tx.commit().unwrap();
        }
    })
}

#[test]
fn a_write_waiting_behind_back_to_back_transactions_gets_in_at_the_next_commit() {
    let pool = pool_with_table("turns-fair");
    let writer = write_back_to_back(crate::Pool::clone(&pool), Duration::from_secs(3));
    thread::sleep(Duration::from_millis(50));

    let started = Instant::now();
    pool.get()
        .unwrap()
        .execute("INSERT INTO t (n) VALUES (2)", [])
        .unwrap();
    let waited = started.elapsed();
    writer.join().unwrap();

    assert!(waited < Duration::from_millis(500), "waited {waited:?}");
}

#[test]
fn a_wait_retries_every_few_milliseconds_and_gives_up_after_thirty_seconds() {
    let first = super::next_wait(Duration::ZERO);
    let last = super::next_wait(super::PATIENCE - Duration::from_millis(1));
    let spent = super::next_wait(super::PATIENCE);

    assert_eq!(first, Some(super::RETRY_EVERY));
    assert_eq!(last, Some(Duration::from_millis(1)));
    assert_eq!(spent, None);
}

fn refused(code: i32) -> rusqlite::Error {
    rusqlite::Error::SqliteFailure(ffi::Error::new(code), None)
}

#[test]
fn what_finds_the_database_busy_is_tried_again_until_it_is_free() {
    let tries = Cell::new(0);

    let done = super::once_free(|| {
        tries.set(tries.get() + 1);
        match tries.get() {
            1 => Err(refused(ffi::SQLITE_BUSY)),
            2 => Err(refused(ffi::SQLITE_BUSY_RECOVERY)),
            _ => Ok("free"),
        }
    });

    assert_eq!(done, Ok("free"));
    assert_eq!(tries.get(), 3);
}

#[test]
fn what_fails_for_another_reason_than_a_busy_database_is_tried_once() {
    let tries = Cell::new(0);

    let done = super::once_free(|| {
        tries.set(tries.get() + 1);
        Err::<(), _>(refused(ffi::SQLITE_READONLY))
    });

    assert_eq!(done, Err(refused(ffi::SQLITE_READONLY)));
    assert_eq!(tries.get(), 1);
}
