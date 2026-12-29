use std::cell::Cell;
use std::sync::{Barrier, Weak};
use std::thread;
use std::time::{Duration, Instant};

use rusqlite::{ffi, Connection, Error, TransactionBehavior};

use super::until_free;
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

#[test]
fn a_write_that_waited_its_thirty_seconds_stops_waiting_and_the_next_starts_anew() {
    super::WAIT_STARTED.set(Instant::now().checked_sub(super::PATIENCE));

    let asked = [1, 0, 1].map(super::wait_for_turn);

    assert_eq!(asked, [false, true, true]);
}

#[test]
fn a_commit_gives_way_only_to_somebody_who_waited_a_moment_ago() {
    let gone = Instant::now().checked_sub(super::WAITER_GONE_AFTER);

    let waiting = [None, gone, Some(Instant::now())].map(super::is_waiting);

    assert_eq!(waiting, [false, false, true]);
}

#[test]
fn a_new_database_opened_twice_at_once_makes_the_second_wait() {
    for _ in 0..50 {
        let dir = kroma_testing::temp_dir("turns-new");
        let path = dir.path().join("new.db");
        let at_once = Barrier::new(2);
        let open = || {
            at_once.wait();
            crate::open(&path).map(drop)
        };

        let opened = thread::scope(|threads| {
            [threads.spawn(open), threads.spawn(open)].map(|one| one.join().unwrap())
        });

        assert!(opened.iter().all(Result::is_ok), "{opened:?}");
    }
}

#[test]
fn only_a_busy_database_is_asked_again() {
    let asked = |refusal: fn() -> Error| {
        let times = Cell::new(0);
        let answer = until_free(|| {
            times.set(times.get() + 1);
            if times.get() < 3 {
                Err(refusal())
            } else {
                Ok(())
            }
        });
        (times.get(), answer.is_ok())
    };

    let busy = asked(|| Error::SqliteFailure(ffi::Error::new(ffi::SQLITE_BUSY), None));
    let broken = asked(|| Error::SqliteFailure(ffi::Error::new(ffi::SQLITE_CORRUPT), None));

    assert_eq!((busy, broken), ((3, true), (1, false)));
}

#[test]
fn a_write_whose_pool_is_gone_is_still_written() {
    let dir = kroma_testing::temp_dir("turns-orphan");
    let mut conn = Connection::open(dir.path().join("kept.db")).unwrap();
    conn.pragma_update(None, "journal_mode", "WAL").unwrap();
    super::take_turns(&mut conn, Weak::new()).unwrap();

    conn.execute_batch("CREATE TABLE t (n INTEGER)").unwrap();

    assert!(conn.table_exists(None, "t").unwrap());
}
