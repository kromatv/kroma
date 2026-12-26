use std::path::{Path, PathBuf};

use super::{pass, warm};

const DATABASE: usize = 2 * 1024 * 1024 + 10;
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
    let held = pass(&path, None);
    std::fs::remove_file(&path).unwrap();

    let second = warm(&path, held).unwrap();

    assert_eq!(second.read, DATABASE as u64);
}

#[test]
fn a_missing_file_keeps_nothing_open() {
    let dir = tempfile::tempdir().unwrap();

    let held = pass(&dir.path().join("kroma.db"), None);

    assert!(held.is_none());
}
