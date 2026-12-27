use std::path::PathBuf;

use rusqlite::Connection;

use super::*;
use crate::schema::legacy_database;

const FIRST: u32 = 1;

struct Upgraded {
    _dir: kroma_testing::TempDir,
    path: PathBuf,
}

fn upgraded() -> Upgraded {
    let dir = kroma_testing::temp_dir("going-back");
    let path = dir.path().join("kroma.db");
    let earlier = legacy_database(&path).get().unwrap();
    earlier.pragma_update(None, "user_version", FIRST).unwrap();
    drop(earlier);
    init(&path).unwrap();
    Upgraded { _dir: dir, path }
}

fn version(path: &Path) -> u32 {
    kroma_sqlite::version_of(path).unwrap().unwrap()
}

#[test]
fn a_database_the_build_before_still_reads_stays_as_it_is() {
    let database = upgraded();

    go_back(&database.path, steps::READABLE_FROM, FIRST).unwrap();
    go_back(&database.path, schema_version(), FIRST).unwrap();

    assert_eq!(version(&database.path), schema_version());
}

#[test]
fn a_database_the_new_build_never_upgraded_stays_as_it_is() {
    let dir = kroma_testing::temp_dir("going-back-untouched");
    let path = dir.path().join("kroma.db");
    let earlier = legacy_database(&path).get().unwrap();
    earlier.pragma_update(None, "user_version", FIRST).unwrap();

    go_back(&path, FIRST, FIRST).unwrap();

    assert_eq!(version(&path), FIRST);
}

#[test]
fn a_database_the_build_before_cannot_read_goes_back_to_its_copy() {
    let database = upgraded();

    go_back(&database.path, FIRST, FIRST).unwrap();

    assert_eq!(version(&database.path), FIRST);
}

#[test]
fn a_database_with_no_copy_from_the_build_before_is_left_alone() {
    let database = upgraded();

    let refused = go_back(&database.path, FIRST + 1, FIRST + 1).unwrap_err();

    assert_eq!(
        refused.to_string(),
        "no copy of the database at version 2 was kept"
    );
    assert_eq!(version(&database.path), schema_version());
}

#[test]
fn a_data_folder_with_no_database_has_nothing_to_go_back_from() {
    let dir = kroma_testing::temp_dir("going-back-empty");

    let went_back = go_back(&dir.path().join("kroma.db"), FIRST, FIRST);

    assert!(went_back.is_ok());
}

fn upgraded_by_a_later_build(readable_from: u32) -> Upgraded {
    let database = upgraded();
    let known = schema_version();
    let conn = Connection::open(&database.path).unwrap();
    let copy = database.path.with_added_extension(format!("pre-v{known}"));
    conn.execute("VACUUM INTO ?1", [copy.to_string_lossy()])
        .unwrap();
    conn.execute(
        "INSERT INTO schema_history (version, readable_from, at) VALUES (?1, ?2, 0)",
        [known + 1, readable_from],
    )
    .unwrap();
    conn.pragma_update(None, "user_version", known + 1).unwrap();
    database
}

#[test]
fn a_build_that_comes_back_keeps_a_later_database_it_still_reads() {
    let database = upgraded_by_a_later_build(schema_version());

    let went_back = come_back(&database.path).unwrap();

    assert_eq!(went_back, None);
    assert_eq!(version(&database.path), schema_version() + 1);
}

#[test]
fn a_build_that_comes_back_takes_its_own_copy_of_a_database_it_cannot_read() {
    let database = upgraded_by_a_later_build(schema_version() + 1);

    let went_back = come_back(&database.path).unwrap();

    assert_eq!(went_back, Some(schema_version()));
    assert!(init(&database.path).is_ok());
}

#[test]
fn a_build_that_comes_back_to_no_copy_says_so_and_changes_nothing() {
    let database = upgraded_by_a_later_build(schema_version() + 1);
    for copy in std::fs::read_dir(database.path.parent().unwrap()).unwrap() {
        let copy = copy.unwrap().path();
        if copy.to_string_lossy().contains(".pre-v") {
            std::fs::remove_file(copy).unwrap();
        }
    }

    let refused = come_back(&database.path).unwrap_err();

    assert_eq!(
        refused.to_string(),
        "no copy of the database this KROMA reads was kept"
    );
    assert_eq!(version(&database.path), schema_version() + 1);
}
