use std::path::Path;

use rusqlite::Connection;

use super::copy_database;
use crate::migrate::user_version;
use crate::Statements;

const NOTES: &str = "CREATE TABLE notes (id TEXT PRIMARY KEY);
                     INSERT INTO notes VALUES ('kept');
                     PRAGMA user_version = 4;";

fn database(path: &Path) -> Connection {
    let conn = Connection::open(path).unwrap();
    conn.execute_batch(crate::PRAGMAS).unwrap();
    conn.execute_batch(NOTES).unwrap();
    conn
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
    conn.execute_batch(
        "CREATE TABLE sizes (bytes INTEGER CHECK (bytes > 0));
         PRAGMA ignore_check_constraints = ON;
         INSERT INTO sizes VALUES (-1);
         PRAGMA ignore_check_constraints = OFF;",
    )
    .unwrap();

    copy_database(&conn, &source, &copy).unwrap();

    assert!(copy.is_file());
}
