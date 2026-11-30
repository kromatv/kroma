#![cfg(not(target_family = "wasm"))]

use kroma_sqlite::Pool;

const SOFT_HEAP_LIMIT: i64 = 64 * 1024 * 1024;

fn heap_bytes() -> i64 {
    // SAFETY: sqlite3_memory_used reads a counter and takes no argument.
    unsafe { rusqlite::ffi::sqlite3_memory_used() }
}

fn a_table_held_in_the_wal(pool: &Pool) {
    let conn = pool.get().unwrap();
    conn.execute_batch("CREATE TABLE items (id TEXT PRIMARY KEY, metadata TEXT); BEGIN;")
        .unwrap();
    let metadata = "x".repeat(4_500);
    for i in 0..3_000 {
        conn.execute(
            "INSERT INTO items VALUES (?1, ?2)",
            rusqlite::params![format!("item-{i}"), metadata],
        )
        .unwrap();
    }
    conn.execute_batch("COMMIT").unwrap();
}

fn read_through_each(pool: &Pool, connections: usize) {
    let held: Vec<_> = (0..connections).map(|_| pool.get().unwrap()).collect();
    for conn in &held {
        let rows: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM items WHERE length(metadata) > 0",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(rows, 3_000);
    }
}

#[test]
fn eight_connections_reading_the_wal_keep_to_the_soft_heap_limit_between_them() {
    let dir = kroma_testing::temp_dir("page-cache");
    let pool = kroma_sqlite::open_with(&dir.path().join("kroma.db"), 8).unwrap();
    a_table_held_in_the_wal(&pool);

    read_through_each(&pool, 8);

    let limit: i64 = pool
        .get()
        .unwrap()
        .query_row("PRAGMA soft_heap_limit", [], |r| r.get(0))
        .unwrap();
    assert_eq!(limit, SOFT_HEAP_LIMIT);
    assert!(
        heap_bytes() <= SOFT_HEAP_LIMIT * 5 / 4,
        "{} bytes",
        heap_bytes()
    );
}
