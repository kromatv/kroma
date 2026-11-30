use std::thread;
use std::time::{Duration, Instant};

use rusqlite::TransactionBehavior;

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
fn the_wal_is_checkpointed_once_it_holds_ten_thousand_pages() {
    let pool = pool_with_table("turns-checkpoint");
    let wal = std::path::PathBuf::from(format!("{}-wal", pool.path().display()));
    let megabyte = vec![7u8; 1 << 20];

    let conn = pool.get().unwrap();
    for _ in 0..64 {
        conn.execute("INSERT INTO t (payload) VALUES (?1)", [&megabyte])
            .unwrap();
    }

    let size = std::fs::metadata(&wal).unwrap().len();
    assert!(size < 48 << 20, "the WAL grew to {size} bytes");
}
