use super::*;
use crate::{migrate_store_sql, SqlStep, Statements};

const BASELINE: &str = "CREATE TABLE notes (body TEXT NOT NULL);";

const STEPS: [SqlStep; 3] = [
    SqlStep {
        name: "pinned",
        sql: "ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;",
        rebuilds: false,
    },
    SqlStep {
        name: "colour",
        sql: "ALTER TABLE notes ADD COLUMN colour TEXT;",
        rebuilds: false,
    },
    SqlStep {
        name: "shared",
        sql: "ALTER TABLE notes ADD COLUMN shared INTEGER;",
        rebuilds: false,
    },
];

struct Notes {
    path: PathBuf,
    _dir: kroma_testing::TempDir,
}

impl Notes {
    fn new(tag: &str) -> Self {
        let dir = kroma_testing::temp_dir(tag);
        Self {
            path: dir.path().join("module.sqlite"),
            _dir: dir,
        }
    }

    fn upgraded_to(&self, version: usize) -> crate::Pool {
        let pool = crate::open(&self.path).unwrap();
        migrate_store_sql(&pool, "tv.kroma.notes", BASELINE, &STEPS[..version - 1]).unwrap();
        pool
    }

    fn write(&self, body: &str) {
        let conn = open_owned(&self.path).unwrap();
        conn.execute("INSERT INTO notes (body) VALUES (?1)", [body]).unwrap();
    }

    fn beside(&self, name: &str) -> PathBuf {
        self.path.with_file_name(name)
    }
}

fn bodies(file: &Path) -> Vec<String> {
    let conn = open_owned(file).unwrap();
    conn.column("SELECT body FROM notes ORDER BY rowid", [])
        .unwrap()
}

#[test]
fn a_database_goes_back_to_what_it_held_before_its_upgrade() {
    let notes = Notes::new("rewind-back");
    notes.upgraded_to(1);
    notes.write("before");
    notes.upgraded_to(2);
    notes.write("after");

    let back = rewind(&notes.path, 1).unwrap();

    assert_eq!(back, Some(1));
    assert_eq!(version_of(&notes.path).unwrap(), Some(1));
    assert_eq!(bodies(&notes.path), ["before"]);
}

#[test]
fn what_a_database_held_is_kept_beside_it_when_it_goes_back() {
    let notes = Notes::new("rewind-kept");
    notes.upgraded_to(1);
    notes.write("before");
    notes.upgraded_to(2);
    notes.write("after");

    rewind(&notes.path, 1).unwrap();

    let kept = notes.beside("module.sqlite.at-v2");
    assert_eq!(version_of(&kept).unwrap(), Some(2));
    assert_eq!(bodies(&kept), ["before", "after"]);
}

#[test]
fn a_connection_left_open_reads_what_the_database_went_back_to() {
    let notes = Notes::new("rewind-open");
    notes.upgraded_to(1);
    notes.write("before");
    let pool = notes.upgraded_to(2);
    let open = pool.get().unwrap();
    open.execute("INSERT INTO notes (body) VALUES ('after')", []).unwrap();

    rewind(&notes.path, 1).unwrap();

    let read: i64 = open.value("SELECT COUNT(*) FROM notes", []).unwrap();
    assert_eq!(read, 1);
    assert_eq!(user_version(&open).unwrap(), 1);
}

#[test]
fn the_newest_copy_the_earlier_build_reads_is_the_one_taken() {
    let notes = Notes::new("rewind-newest");
    for version in 1..=4 {
        notes.upgraded_to(version);
        notes.write(&format!("at {version}"));
    }

    let copy = earlier_copy(&notes.path, 3).unwrap();
    let back = rewind(&notes.path, 3).unwrap();

    assert_eq!(copy.file, notes.beside("module.sqlite.pre-v3"));
    assert!(copy.taken_at.unwrap() <= std::time::SystemTime::now());
    assert_eq!(back, Some(3));
    assert_eq!(bodies(&notes.path), ["at 1", "at 2", "at 3"]);
}

#[test]
fn a_database_with_no_copy_old_enough_is_left_as_it_is() {
    let notes = Notes::new("rewind-none");
    notes.upgraded_to(2);
    notes.write("kept");
    notes.upgraded_to(3);

    let back = rewind(&notes.path, 1).unwrap();

    assert_eq!(back, None);
    assert_eq!(version_of(&notes.path).unwrap(), Some(3));
    assert_eq!(bodies(&notes.path), ["kept"]);
    assert!(!notes.beside("module.sqlite.at-v3").exists());
}

#[test]
fn a_copy_that_is_not_at_the_version_it_is_named_after_changes_nothing() {
    let notes = Notes::new("rewind-misnamed");
    notes.upgraded_to(1);
    notes.upgraded_to(2);
    notes.write("kept");
    std::fs::rename(notes.beside("module.sqlite.pre-v1"), notes.beside("module.sqlite.pre-v0")).unwrap();

    let refused = rewind(&notes.path, 0).unwrap_err();

    assert!(refused.to_string().ends_with("module.sqlite.pre-v0 is at schema version 1"), "{refused}");
    assert_eq!(bodies(&notes.path), ["kept"]);
    assert!(!notes.beside("module.sqlite.at-v2").exists());
}

#[test]
fn going_back_again_keeps_only_what_the_database_held_last() {
    let notes = Notes::new("rewind-again");
    for version in 1..=3 {
        notes.upgraded_to(version);
    }

    rewind(&notes.path, 2).unwrap();
    rewind(&notes.path, 1).unwrap();

    assert!(notes.beside("module.sqlite.at-v2").exists());
    assert!(!notes.beside("module.sqlite.at-v3").exists());
}

#[test]
fn a_database_that_starts_over_is_new_and_what_it_held_is_kept() {
    let notes = Notes::new("rewind-over");
    notes.upgraded_to(2);
    notes.write("kept");

    start_over(&notes.path).unwrap();
    let emptied = version_of(&notes.path).unwrap();
    notes.upgraded_to(1);

    assert_eq!(emptied, Some(0));
    assert_eq!(version_of(&notes.path).unwrap(), Some(1));
    assert!(bodies(&notes.path).is_empty());
    assert_eq!(bodies(&notes.beside("module.sqlite.at-v2")), ["kept"]);
}

#[test]
fn a_database_that_went_back_holds_again_what_was_kept_of_it() {
    let notes = Notes::new("rewind-undone");
    notes.upgraded_to(1);
    notes.upgraded_to(2);
    notes.write("kept");
    rewind(&notes.path, 1).unwrap();

    bring_back(&notes.path, 2).unwrap();

    assert_eq!(version_of(&notes.path).unwrap(), Some(2));
    assert_eq!(bodies(&notes.path), ["kept"]);
}

#[test]
fn a_database_that_never_went_back_has_nothing_to_bring_back() {
    let notes = Notes::new("rewind-nothing-kept");
    notes.upgraded_to(2);
    notes.write("kept");

    let refused = bring_back(&notes.path, 3);

    assert!(refused.is_err());
    assert_eq!(bodies(&notes.path), ["kept"]);
}

#[test]
fn a_kept_copy_cut_in_pages_of_another_size_is_named_and_not_brought_back() {
    let notes = Notes::new("rewind-other-pages");
    notes.upgraded_to(2);
    notes.write("kept");
    let conn = Connection::open(notes.beside("module.sqlite.at-v3")).unwrap();
    conn.execute_batch("PRAGMA page_size = 8192; PRAGMA user_version = 3;").unwrap();

    let refused = bring_back(&notes.path, 3).unwrap_err().to_string();

    assert!(refused.ends_with("module.sqlite.at-v3"), "{refused}");
    assert_eq!(bodies(&notes.path), ["kept"]);
}

#[test]
fn a_database_that_cannot_be_kept_first_does_not_go_back() {
    let notes = Notes::new("rewind-unkept");
    notes.upgraded_to(1);
    notes.upgraded_to(2);
    notes.write("kept");
    std::fs::create_dir(notes.beside("module.sqlite.at-v2")).unwrap();

    let refused = rewind(&notes.path, 1).unwrap_err().to_string();

    assert!(refused.starts_with("keep ") && refused.ends_with("module.sqlite.at-v2"), "{refused}");
    assert_eq!(bodies(&notes.path), ["kept"]);
}

#[test]
fn a_database_that_is_not_there_has_no_version_and_is_not_created() {
    let notes = Notes::new("rewind-absent");

    let version = version_of(&notes.path).unwrap();

    assert_eq!(version, None);
    assert!(!notes.path.exists());
}

#[cfg(unix)]
#[test]
fn what_is_kept_beside_the_database_stays_private() {
    use std::os::unix::fs::PermissionsExt;

    let notes = Notes::new("rewind-private");
    notes.upgraded_to(1);
    notes.upgraded_to(2);

    rewind(&notes.path, 1).unwrap();

    let kept = std::fs::metadata(notes.beside("module.sqlite.at-v2")).unwrap();
    assert_eq!(kept.permissions().mode() & 0o777, 0o600);
}
