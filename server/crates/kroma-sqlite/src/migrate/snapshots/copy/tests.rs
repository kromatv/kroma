use std::fs::File;
use std::io;
use std::path::Path;

use rusqlite::Connection;

use super::{copy_database, copy_with, reads_back};
use crate::migrate::user_version;
use crate::Statements;

const NOTES: &str = "CREATE TABLE notes (id TEXT PRIMARY KEY);
                     INSERT INTO notes VALUES ('kept');
                     PRAGMA user_version = 4;";

const WRONG_ROW: &str = "CREATE TABLE sizes (bytes INTEGER CHECK (bytes > 0));
                         PRAGMA ignore_check_constraints = ON;
                         INSERT INTO sizes VALUES (-1);
                         PRAGMA ignore_check_constraints = OFF;";

fn database(path: &Path) -> Connection {
    let conn = Connection::open(path).unwrap();
    conn.execute_batch(crate::PRAGMAS).unwrap();
    conn.execute_batch(NOTES).unwrap();
    conn
}

fn same_bytes(mut from: &File, mut to: &File) -> io::Result<()> {
    io::copy(&mut from, &mut to).map(drop)
}

fn half_the_bytes(from: &File, to: &File) -> io::Result<()> {
    same_bytes(from, to)?;
    to.set_len(from.metadata()?.len() / 2)
}

fn never_shared(_from: &File, _to: &File) -> io::Result<()> {
    panic!("nothing is shared while the log still holds rows")
}

fn rows_of(path: &Path) -> i64 {
    let conn = Connection::open(path).unwrap();
    conn.value("SELECT COUNT(*) FROM notes", []).unwrap()
}

fn files_in(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

#[test]
fn a_copy_holds_the_rows_and_the_version_and_leaves_no_draft() {
    let dir = kroma_testing::temp_dir("copy-whole");
    let (source, copy) = (
        dir.path().join("notes.db"),
        dir.path().join("notes.db.pre-v4"),
    );
    let conn = database(&source);
    std::fs::write(dir.path().join("notes.db.copying"), "left by a power cut").unwrap();

    copy_database(&conn, &source, &copy).unwrap();
    drop(conn);

    let kept = Connection::open(&copy).unwrap();
    let rows: i64 = kept.value("SELECT COUNT(*) FROM notes", []).unwrap();
    assert_eq!((rows, user_version(&kept).unwrap()), (1, 4));
    assert_eq!(files_in(dir.path()), ["notes.db", "notes.db.pre-v4"]);
}

#[test]
fn a_copy_that_fails_leaves_the_one_before_it_and_no_draft() {
    let dir = kroma_testing::temp_dir("copy-fails");
    let (source, copy) = (
        dir.path().join("notes.db"),
        dir.path().join("notes.db.pre-v4"),
    );
    std::fs::write(&copy, "the copy before").unwrap();
    let conn = database(&source);
    conn.execute_batch("BEGIN").unwrap();

    let err = copy_database(&conn, &source, &copy).unwrap_err();
    drop(conn);

    assert!(
        format!("{err:#}").contains("could not be copied"),
        "{err:#}"
    );
    assert_eq!(std::fs::read_to_string(&copy).unwrap(), "the copy before");
    assert_eq!(files_in(dir.path()), ["notes.db", "notes.db.pre-v4"]);
}

#[test]
fn a_row_the_database_already_held_wrong_does_not_stop_the_copy() {
    let dir = kroma_testing::temp_dir("copy-quirk");
    let (source, copy) = (
        dir.path().join("notes.db"),
        dir.path().join("notes.db.pre-v4"),
    );
    let conn = database(&source);
    conn.execute_batch(WRONG_ROW).unwrap();

    copy_database(&conn, &source, &copy).unwrap();

    assert!(copy.is_file());
}

#[test]
fn a_copy_with_a_wrong_row_its_database_does_not_have_is_refused() {
    let dir = kroma_testing::temp_dir("copy-wrong");
    let conn = database(&dir.path().join("notes.db"));
    let draft = dir.path().join("notes.db.copying");
    database(&draft).execute_batch(WRONG_ROW).unwrap();

    let err = reads_back(&conn, &draft).unwrap_err();

    assert!(err.to_string().contains("does not read back whole"), "{err:#}");
}

#[test]
fn a_shared_copy_holds_what_was_still_in_the_log_and_keeps_none_of_its_own() {
    let dir = kroma_testing::temp_dir("copy-shared");
    let (source, copy) = (dir.path().join("notes.db"), dir.path().join("notes.db.pre-v4"));
    let conn = database(&source);
    conn.execute("INSERT INTO notes VALUES ('in the log')", []).unwrap();

    copy_with(same_bytes, &conn, (&source, &copy)).unwrap();
    conn.execute("INSERT INTO notes VALUES ('after the copy')", []).unwrap();
    drop(conn);
    let kept = rows_of(&copy);

    assert_eq!((kept, rows_of(&source)), (2, 3));
    assert_eq!(files_in(dir.path()), ["notes.db", "notes.db.pre-v4"]);
}

#[test]
fn a_file_shared_in_part_is_written_out_instead() {
    let dir = kroma_testing::temp_dir("copy-in-part");
    let (source, copy) = (dir.path().join("notes.db"), dir.path().join("notes.db.pre-v4"));
    let conn = database(&source);

    copy_with(half_the_bytes, &conn, (&source, &copy)).unwrap();

    assert_eq!(rows_of(&copy), 1);
}

#[test]
fn a_database_someone_still_reads_is_written_out_instead() {
    let dir = kroma_testing::temp_dir("copy-read");
    let (source, copy) = (dir.path().join("notes.db"), dir.path().join("notes.db.pre-v4"));
    let conn = database(&source);
    conn.busy_timeout(std::time::Duration::ZERO).unwrap();
    let reader = Connection::open(&source).unwrap();
    reader.execute_batch("BEGIN; SELECT * FROM notes;").unwrap();
    conn.execute("INSERT INTO notes VALUES ('in the log')", []).unwrap();

    copy_with(never_shared, &conn, (&source, &copy)).unwrap();

    assert_eq!(rows_of(&copy), 2);
}
