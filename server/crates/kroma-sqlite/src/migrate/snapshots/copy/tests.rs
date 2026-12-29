use std::path::{Path, PathBuf};

use rusqlite::Connection;

use super::{copy_database, Draft};
use crate::migrate::user_version;
use crate::{journal_of, Statements};

const NOTES: &str = "CREATE TABLE notes (id TEXT PRIMARY KEY);
                     INSERT INTO notes VALUES ('kept');
                     PRAGMA user_version = 4;";

struct Copied {
    dir: kroma_testing::TempDir,
    source: PathBuf,
    copy: PathBuf,
    conn: Connection,
}

fn to_copy(name: &str) -> Copied {
    let dir = kroma_testing::temp_dir(name);
    let source = dir.path().join("notes.db");
    let conn = Connection::open(&source).unwrap();
    conn.execute_batch(crate::PRAGMAS).unwrap();
    conn.execute_batch(NOTES).unwrap();
    let copy = dir.path().join("notes.db.pre-v4");
    Copied {
        dir,
        source,
        copy,
        conn,
    }
}

impl Copied {
    fn draft(&self) -> anyhow::Result<Draft> {
        Draft::of(&self.conn, &self.source, &self.copy)
    }

    fn write(&self, id: &str) {
        self.conn
            .execute("INSERT INTO notes VALUES (?1)", [id])
            .unwrap();
    }

    fn files(&self) -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(self.dir.path())
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .filter(|name| !name.ends_with("-wal") && !name.ends_with("-shm"))
            .collect();
        names.sort();
        names
    }
}

fn rows_of(path: &Path) -> i64 {
    let conn = Connection::open(path).unwrap();
    conn.value("SELECT COUNT(*) FROM notes", []).unwrap()
}

#[test]
fn a_copy_holds_the_rows_and_the_version_and_leaves_no_draft() {
    let it = to_copy("copy-whole");
    std::fs::write(
        it.dir.path().join("notes.db.copying"),
        "left by a power cut",
    )
    .unwrap();

    copy_database(&it.conn, &it.source, &it.copy).unwrap();

    let kept = Connection::open(&it.copy).unwrap();
    assert_eq!((rows_of(&it.copy), user_version(&kept).unwrap()), (1, 4));
    assert_eq!(it.files(), ["notes.db", "notes.db.pre-v4"]);
}

#[test]
fn a_copy_holds_what_was_still_in_the_log_and_keeps_none_of_its_own() {
    let it = to_copy("copy-log");
    it.conn
        .execute_batch("PRAGMA wal_checkpoint(TRUNCATE)")
        .unwrap();
    it.write("in the log");

    copy_database(&it.conn, &it.source, &it.copy).unwrap();
    it.write("after the copy");

    assert!(!journal_of(&it.copy, "-wal").exists());
    assert_eq!((rows_of(&it.copy), rows_of(&it.source)), (2, 3));
}

#[test]
fn a_database_someone_still_reads_is_copied_whole() {
    let it = to_copy("copy-read");
    let reader = Connection::open(&it.source).unwrap();
    reader.execute_batch("BEGIN; SELECT * FROM notes;").unwrap();
    it.write("in the log");

    copy_database(&it.conn, &it.source, &it.copy).unwrap();

    assert_eq!(rows_of(&it.copy), 2);
}

#[test]
fn a_database_without_a_log_is_copied_from_its_file_alone() {
    let it = to_copy("copy-no-log");
    it.conn
        .query_row("PRAGMA journal_mode = DELETE", [], |_| Ok(()))
        .unwrap();

    copy_database(&it.conn, &it.source, &it.copy).unwrap();

    assert_eq!(rows_of(&it.copy), 1);
}

#[test]
fn a_draft_kept_after_the_database_changed_holds_it_as_it_was() {
    let it = to_copy("copy-later");

    let draft = it.draft().unwrap();
    let named_early = it.copy.exists();
    it.write("after the copy");
    it.conn.pragma_update(None, "user_version", 5).unwrap();
    draft.keep().unwrap();

    let kept = Connection::open(&it.copy).unwrap();
    assert!(!named_early);
    assert_eq!((rows_of(&it.copy), user_version(&kept).unwrap()), (1, 4));
}

#[test]
fn a_copy_that_fails_leaves_the_one_before_it_and_no_draft() {
    let it = to_copy("copy-fails");
    std::fs::write(&it.copy, "the copy before").unwrap();
    it.conn.execute_batch("BEGIN").unwrap();

    let err = copy_database(&it.conn, &it.source, &it.copy).unwrap_err();

    assert!(
        format!("{err:#}").contains("could not be copied"),
        "{err:#}"
    );
    assert_eq!(
        std::fs::read_to_string(&it.copy).unwrap(),
        "the copy before"
    );
    assert_eq!(it.files(), ["notes.db", "notes.db.pre-v4"]);
}

#[test]
fn a_draft_that_is_not_the_database_any_more_is_not_kept() {
    let it = to_copy("copy-other");
    let draft = it.draft().unwrap();
    let written = Connection::open(it.dir.path().join("notes.db.copying")).unwrap();
    written.pragma_update(None, "user_version", 9).unwrap();
    drop(written);

    let err = draft.keep().unwrap_err();

    assert!(
        format!("{err:#}").contains("is not the database"),
        "{err:#}"
    );
    assert_eq!(it.files(), ["notes.db"]);
}

fn refused_with_a_log(name: &str, unreadable: impl FnOnce(&Path) -> std::io::Result<()>) {
    let it = to_copy(name);
    it.conn
        .query_row("PRAGMA journal_mode = DELETE", [], |_| Ok(()))
        .unwrap();
    unreadable(&journal_of(&it.source, "-wal")).unwrap();

    let refused = it.draft().map(drop);

    assert!(refused.is_err());
    assert!(!it.dir.path().join("notes.db.copying").exists());
}

#[test]
fn a_log_that_cannot_be_read_leaves_no_copy() {
    refused_with_a_log("copy-log-unread", |log| std::fs::create_dir(log));
}

#[test]
fn a_log_that_cannot_be_opened_leaves_no_copy() {
    refused_with_a_log("copy-log-unopened", |log| {
        std::os::unix::fs::symlink(log, log)
    });
}
