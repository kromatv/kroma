use std::path::{Path, PathBuf};
use std::time::Duration;

use super::{read_through, rest_after, spawn, warm, CHUNK, EVERY, LONGEST_REST};

const DATABASE: usize = CHUNK * 2 + 10;
const LOG: usize = 4_096;

fn database_in(dir: &Path) -> PathBuf {
    let path = dir.join("kroma.db");
    std::fs::write(&path, vec![7u8; DATABASE]).unwrap();
    path
}

#[test]
fn a_pass_reads_the_database_and_its_log() {
    let dir = tempfile::tempdir().unwrap();
    let path = database_in(dir.path());
    std::fs::write(dir.path().join("kroma.db-wal"), vec![7u8; LOG]).unwrap();

    let passed = warm(&path, None).unwrap();

    assert_eq!(passed.read, (DATABASE + LOG) as u64);
}

#[test]
fn a_database_with_no_log_yet_is_read_alone() {
    let dir = tempfile::tempdir().unwrap();
    let path = database_in(dir.path());

    let passed = warm(&path, None).unwrap();

    assert_eq!(passed.read, DATABASE as u64);
}

#[test]
fn the_next_pass_reads_the_file_the_last_one_kept_open() {
    let dir = tempfile::tempdir().unwrap();
    let path = database_in(dir.path());
    let first = warm(&path, None).unwrap();
    std::fs::remove_file(&path).unwrap();

    let second = warm(&path, Some(first.database)).unwrap();

    assert_eq!(second.read, DATABASE as u64);
}

#[test]
fn a_pass_stops_at_the_mapped_window() {
    let dir = tempfile::tempdir().unwrap();
    let file = std::fs::File::open(database_in(dir.path())).unwrap();

    let read = read_through(&file, 100).unwrap();

    assert_eq!(read, 100);
}

#[test]
fn a_missing_file_keeps_nothing_open() {
    let dir = tempfile::tempdir().unwrap();

    let passed = warm(&dir.path().join("kroma.db"), None);

    assert!(passed.is_none());
}

#[test]
fn a_pass_that_reads_the_disk_is_followed_by_a_longer_rest() {
    let from_memory = rest_after(Duration::from_millis(50));
    let from_the_disk = rest_after(Duration::from_secs(3));
    let from_a_busy_disk = rest_after(Duration::from_secs(70));

    assert_eq!(from_memory, EVERY);
    assert_eq!(from_the_disk, Duration::from_secs(27));
    assert_eq!(from_a_busy_disk, LONGEST_REST);
}

fn passes() -> usize {
    kroma_perf::profiler()
        .export(kroma_perf::Window::Hour, serde_json::json!({}))
        .matches("database.warm")
        .count()
}

async fn a_pass_shows() -> bool {
    for _ in 0..200 {
        if passes() > 0 {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    false
}

#[tokio::test(start_paused = true)]
async fn the_first_pass_waits_one_period_and_reports_as_a_job() {
    let _serial = crate::api::it_performance::SERIAL.lock().await;
    let dir = tempfile::tempdir().unwrap();

    spawn(database_in(dir.path()));
    tokio::time::advance(EVERY - Duration::from_secs(1)).await;
    let early = passes();
    tokio::time::advance(Duration::from_secs(2)).await;

    assert_eq!(early, 0);
    assert!(a_pass_shows().await);
}
