use std::time::Duration;

#[cfg(target_os = "linux")]
use super::testing::{film_in_memory, is_on_a_disk, pages_held};
use super::*;

fn written(name: &str) -> (kroma_testing::TempDir, std::path::PathBuf) {
    let dir = kroma_testing::temp_dir(name);
    let path = dir.path().join("episode.mkv");
    std::fs::write(&path, vec![7u8; 256 * 1024]).unwrap();
    (dir, path)
}

#[test]
fn a_file_whose_pages_are_released_while_it_is_read_keeps_every_byte() {
    let (_dir, path) = written("page-release-bytes");

    let releasing = release_every(&path, Duration::from_millis(1));
    std::thread::sleep(Duration::from_millis(20));
    let read = std::fs::read(&path).unwrap();
    drop(releasing);

    assert_eq!(read, vec![7u8; 256 * 1024]);
}

#[test]
fn a_file_that_cannot_be_opened_is_left_to_the_cache() {
    let dir = kroma_testing::temp_dir("page-release-missing");

    let releasing = release_while_reading(&dir.path().join("gone.mkv"));

    assert!(releasing.stop.is_none());
    assert!(releasing.thread.is_none());
}

#[test]
fn an_open_file_s_pages_can_be_released() {
    let (_dir, path) = written("page-release-once");

    let released = release(&std::fs::File::open(&path).unwrap());

    assert!(released.is_ok());
}

#[test]
fn the_releasing_thread_ends_with_its_guard() {
    let (_dir, path) = written("page-release-ends");
    let mut releasing = release_while_reading(&path);
    let thread = releasing.thread.take().unwrap();

    drop(releasing.stop.take());

    assert!(thread.join().is_ok());
}

#[test]
fn a_file_released_while_it_is_written_keeps_every_byte() {
    let dir = kroma_testing::temp_dir("page-release-written");
    let path = dir.path().join("out.mp4");

    let releasing = release_written_every(&path, Duration::from_millis(1));
    std::thread::sleep(Duration::from_millis(5));
    std::fs::write(&path, vec![9u8; 256 * 1024]).unwrap();
    std::thread::sleep(Duration::from_millis(20));
    drop(releasing);

    assert_eq!(std::fs::read(&path).unwrap(), vec![9u8; 256 * 1024]);
}

#[test]
fn a_file_not_written_yet_is_waited_for_rather_than_left_to_the_cache() {
    let dir = kroma_testing::temp_dir("page-release-awaited");

    let releasing = release_while_writing(&dir.path().join("out.mp4"));

    assert!(releasing.stop.is_some());
    assert!(releasing.thread.is_some());
}

#[cfg(target_os = "linux")]
#[test]
fn a_file_released_once_leaves_the_page_cache() {
    let dir = kroma_testing::temp_dir("page-release-read");
    let film = dir.path().join("film.mkv");
    film_in_memory(&film);
    let before = pages_held(&film);

    release_read(&film);

    assert_ne!(before, 0);
    assert!(!is_on_a_disk(dir.path()) || pages_held(&film) == 0);
}
