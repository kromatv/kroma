use std::path::PathBuf;
use std::thread;
use std::time::{Duration, Instant};

use super::{full, Log};
use crate::testing::{temp_pool, TempPool};
use crate::Pool;

const MEGABYTE: usize = 1 << 20;

fn create_table(pool: &Pool) {
    pool.get()
        .unwrap()
        .execute_batch("CREATE TABLE t (payload BLOB)")
        .unwrap();
}

fn pool_with_table(tag: &str) -> TempPool {
    let pool = temp_pool(tag);
    create_table(&pool);
    pool
}

fn write_a_megabyte(pool: &Pool) {
    let payload = vec![7u8; MEGABYTE];
    pool.get()
        .unwrap()
        .execute("INSERT INTO t (payload) VALUES (?1)", [&payload])
        .unwrap();
}

fn size_of(path: PathBuf) -> usize {
    usize::try_from(std::fs::metadata(path).unwrap().len()).unwrap()
}

fn database_size(pool: &Pool) -> usize {
    size_of(pool.path().to_path_buf())
}

fn log_size(pool: &Pool) -> usize {
    size_of(crate::journal_of(pool.path(), "-wal"))
}

fn within_ten_seconds(happened: impl Fn() -> bool) -> bool {
    let until = Instant::now() + Duration::from_secs(10);
    while Instant::now() < until {
        if happened() {
            return true;
        }
        thread::sleep(Duration::from_millis(10));
    }
    false
}

#[test]
fn a_log_is_due_every_thousand_pages_and_counts_again_once_it_starts_over() {
    let log = Log::default();

    let filling = [999, 1_000, 1_000, 1_999, 2_000].map(|pages| log.due(pages));
    let started_over = [3, 999, 1_000].map(|pages| log.due(pages));

    assert_eq!(filling, [false, true, false, false, true]);
    assert_eq!(started_over, [false, false, true]);
}

#[test]
fn a_log_of_a_thousand_pages_is_folded_into_the_database_behind_the_commit() {
    let pool = pool_with_table("checkpoint-behind");

    for _ in 0..5 {
        write_a_megabyte(&pool);
    }

    assert!(within_ten_seconds(|| database_size(&pool) >= 3 * MEGABYTE));
}

#[test]
fn a_shorter_log_is_left_for_later() {
    let pool = pool_with_table("checkpoint-short");

    write_a_megabyte(&pool);
    thread::sleep(Duration::from_millis(300));

    assert!(database_size(&pool) < MEGABYTE);
}

#[test]
fn a_read_beside_the_long_log_of_another_database_folds_nothing() {
    let short = pool_with_table("checkpoint-beside-long");
    let long = pool_with_table("checkpoint-long");
    write_a_megabyte(&short);
    let before = database_size(&short);
    let held = long.get().unwrap();
    let payload = vec![7u8; 5 * MEGABYTE];
    held.execute("INSERT INTO t (payload) VALUES (?1)", [&payload])
        .unwrap();

    short.get().unwrap().execute_batch("SELECT 1").unwrap();
    thread::sleep(Duration::from_millis(300));

    assert_eq!(database_size(&short), before);
}

#[test]
fn a_long_log_is_folded_while_its_connection_is_still_held() {
    let pool = pool_with_table("checkpoint-held");
    let payload = vec![7u8; 5 * MEGABYTE];
    let held = pool.get().unwrap();

    held.execute("INSERT INTO t (payload) VALUES (?1)", [&payload])
        .unwrap();

    assert!(within_ten_seconds(|| database_size(&pool) >= 3 * MEGABYTE));
}

#[test]
fn a_module_kept_to_its_own_file_has_its_log_folded_too() {
    let dir = kroma_testing::temp_dir("checkpoint-guarded");
    let pool = crate::open_guarded(&dir.path().join("module.sqlite"), "tv.kroma.notes").unwrap();
    create_table(&pool);

    for _ in 0..5 {
        write_a_megabyte(&pool);
    }

    assert!(within_ten_seconds(|| database_size(&pool) >= 3 * MEGABYTE));
}

#[test]
fn a_log_that_grew_long_is_cut_back_to_eight_megabytes() {
    let pool = pool_with_table("checkpoint-shrinks");
    let conn = pool.get().unwrap();
    conn.execute_batch("BEGIN").unwrap();
    for _ in 0..24 {
        conn.execute("INSERT INTO t (payload) VALUES (zeroblob(1048576))", [])
            .unwrap();
    }
    conn.execute_batch("COMMIT").unwrap();
    let grown = log_size(&pool);

    drop(conn);
    let mut pauses = (0..8).map(|doubled| Duration::from_millis(100 << doubled));
    let cut_back = pauses.any(|pause| {
        thread::sleep(pause);
        pool.get()
            .unwrap()
            .execute("INSERT INTO t (payload) VALUES (x'07')", [])
            .unwrap();
        log_size(&pool) <= 8 * MEGABYTE
    });

    assert!(grown > 24 * MEGABYTE, "the log only held {grown} bytes");
    assert!(cut_back, "the log still holds {} bytes", log_size(&pool));
}

#[test]
fn a_commit_folds_the_log_itself_from_ten_thousand_pages() {
    assert_eq!([9_999, 10_000].map(full), [false, true]);
}

#[test]
fn a_log_written_faster_than_it_is_folded_stays_short() {
    let pool = pool_with_table("checkpoint-fast");
    let payload = vec![7u8; MEGABYTE];

    for _ in 0..64 {
        pool.execute("INSERT INTO t (payload) VALUES (?1)", [&payload])
            .unwrap();
    }

    let size = log_size(&pool);
    assert!(size < 48 * MEGABYTE, "the log grew to {size} bytes");
}
