use std::fs::File;
use std::time::Duration;

use tokio::sync::watch;
use tokio::time::Instant;

use super::{
    EVERY, FirstPass, Kept, LONGEST_FIRST_PASS, LONGEST_REST, read_through, rest_after, spawn,
};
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

#[tokio::test]
async fn the_program_and_the_database_are_read_through_at_once_and_report_as_jobs() {
    let _serial = crate::api::it_performance::SERIAL.lock().await;
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("kroma.db");
    std::fs::write(&path, [7u8; 10]).unwrap();

    spawn(path).over().await;

    assert!(passes("program.warm") > 0);
    assert!(passes("database.warm") > 0);
}

#[tokio::test(start_paused = true)]
async fn a_file_is_read_again_after_each_rest_with_the_handle_of_the_first_time() {
    let (said, mut heard) = tokio::sync::mpsc::unbounded_channel();
    let read = move |held: Option<File>| {
        said.send(held.is_some()).unwrap();
        held.or_else(|| tempfile::tempfile().ok())
    };
    let mut kept = Kept::by("warm.test", read);

    kept.pass().await;
    let passing = tokio::spawn(kept.on_a_timer());
    let handed = [heard.recv().await, heard.recv().await, heard.recv().await];
    passing.abort();

    assert_eq!(handed, [Some(false), Some(true), Some(true)]);
}

#[tokio::test(start_paused = true)]
async fn a_first_pass_on_a_disk_too_busy_is_not_waited_for_for_ever() {
    let (_reading, first) = watch::channel(false);
    let asked = Instant::now();

    FirstPass(first).over().await;

    assert_eq!(asked.elapsed(), LONGEST_FIRST_PASS);
}
