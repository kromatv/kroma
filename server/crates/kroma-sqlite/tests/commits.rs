#![cfg(not(target_family = "wasm"))]

use std::time::{Duration, Instant};

const GIVEN_TO_A_WAITER: Duration = Duration::from_millis(30);

#[test]
fn a_commit_nobody_waits_for_gives_no_time_away() {
    let folder = kroma_testing::temp_dir("commits");
    let pool = kroma_sqlite::open(&folder.path().join("commits.db")).unwrap();
    let conn = pool.get().unwrap();
    conn.execute_batch("CREATE TABLE t (n INTEGER)").unwrap();

    let took = (0..20).map(|n| {
        let started = Instant::now();
        conn.execute("INSERT INTO t VALUES (?1)", [n]).unwrap();
        started.elapsed()
    });

    let quickest = took.min().unwrap();
    assert!(quickest < GIVEN_TO_A_WAITER, "{quickest:?}");
}
