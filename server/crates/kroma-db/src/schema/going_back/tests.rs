use std::path::PathBuf;

use super::*;
use crate::schema::{init, legacy_database, schema_version};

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
