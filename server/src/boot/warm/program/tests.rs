use std::fs::File;
use std::io::Seek;

use super::pass;

#[test]
fn a_pass_reads_the_whole_program_and_keeps_it_open() {
    let size = std::env::current_exe().unwrap().metadata().unwrap().len();

    let mut held = pass(None).unwrap();

    let read = held.stream_position().unwrap();
    assert_eq!(read, size.min(crate::db::MAPPED_BYTES));
}

#[test]
fn the_next_pass_reads_the_file_the_last_one_kept_open() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("replaced");
    std::fs::write(&path, b"the program that still runs").unwrap();
    let running = File::open(&path).unwrap();
    std::fs::remove_file(&path).unwrap();

    let mut held = pass(Some(running)).unwrap();

    assert_eq!(held.stream_position().unwrap(), 27);
}

#[test]
fn a_file_that_cannot_be_read_is_not_kept() {
    let dir = tempfile::tempdir().unwrap();
    let folder = File::open(dir.path()).unwrap();

    assert!(pass(Some(folder)).is_none());
}
