use std::fs::File;
use std::time::Duration;

use super::{read_through, rest_after, spawn, EVERY, LONGEST_REST};
use crate::db::MAPPED_BYTES;

#[test]
fn a_pass_stops_at_the_mapped_window() {
    let file = tempfile::tempfile().unwrap();
    file.set_len(MAPPED_BYTES + 10).unwrap();

    let read = read_through(&file).unwrap();

    assert_eq!(read, MAPPED_BYTES);
}

#[test]
fn a_pass_starts_again_from_the_beginning() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("kept");
    std::fs::write(&path, [7u8; 10]).unwrap();
    let file = File::open(&path).unwrap();
    read_through(&file).unwrap();

    let again = read_through(&file).unwrap();

    assert_eq!(again, 10);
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

fn passes(job: &str) -> usize {
    kroma_perf::profiler()
        .export(kroma_perf::Window::Hour, serde_json::json!({}))
        .matches(job)
        .count()
}

async fn a_pass_shows(job: &str) -> bool {
    for _ in 0..200 {
        if passes(job) > 0 {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    false
}

#[tokio::test(start_paused = true)]
async fn the_first_passes_wait_one_period_and_report_as_jobs() {
    let _serial = crate::api::it_performance::SERIAL.lock().await;
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("kroma.db");
    std::fs::write(&path, [7u8; 10]).unwrap();

    spawn(path);
    tokio::time::advance(EVERY - Duration::from_secs(1)).await;
    let early = passes("database.warm") + passes("program.warm");
    tokio::time::advance(Duration::from_secs(2)).await;

    assert_eq!(early, 0);
    assert!(a_pass_shows("database.warm").await);
    assert!(a_pass_shows("program.warm").await);
}
