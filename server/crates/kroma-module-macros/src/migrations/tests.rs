use super::*;
use crate::test_support::Scratch;

const NOTES: &str = "CREATE TABLE notes (id TEXT PRIMARY KEY);\n";
const NOTES_SHA256: &str = "fb0d6c3e1a4f73f44a3603eca86f5d95866b0bc2ff44807da8487fb78997a93a";

fn included(scratch: &Scratch, name: &str) -> String {
    format!(
        "include_str!({:?})",
        scratch.migration(name).to_string_lossy()
    )
}

fn locked(scratch: &Scratch, names: &[&str]) {
    let lines: String = names
        .iter()
        .map(|name| {
            let bytes = std::fs::read(scratch.migration(name)).unwrap();
            format!("{}  {name}\n", digest(&bytes))
        })
        .collect();
    scratch.write_migration(LOCK, &lines);
}

#[test]
fn the_first_file_is_the_baseline_and_every_later_one_a_step_in_number_order() {
    let scratch = Scratch::new("migrations-order");
    scratch.write_migration(
        "0002_pinned.sql",
        "ALTER TABLE notes ADD COLUMN pinned INTEGER;",
    );
    scratch.write_migration("0001_notes.sql", NOTES);
    scratch.write_migration("README.md", "notes");

    let out = scratch.expand_migrations().unwrap();

    let baseline = included(&scratch, "0001_notes.sql");
    let pinned = included(&scratch, "0002_pinned.sql");
    assert_eq!(
        out,
        format!(
            "::db::{{Migrations, Run, Step}};  Migrations {{ baseline: {baseline}, steps: &[Step {{ name: \"0002_pinned\", run: Run::Sql({pinned}), rebuilds: false }}] }}"
        )
    );
}

#[test]
fn a_step_whose_first_line_says_it_rebuilds_turns_foreign_keys_off_around_it() {
    let scratch = Scratch::new("migrations-rebuilds");
    scratch.write_migration("0001_notes.sql", NOTES);
    scratch.write_migration("0002_rebuild.sql", "-- kroma: rebuilds\nDROP TABLE notes;");

    let out = scratch.expand_migrations().unwrap();

    assert!(out.contains("rebuilds: true"), "{out}");
}

#[test]
fn a_gap_in_the_numbers_fails_the_compile_and_names_the_number_owed() {
    let scratch = Scratch::new("migrations-gap");
    scratch.write_migration("0001_notes.sql", NOTES);
    scratch.write_migration("0003_tags.sql", "SELECT 1;");

    let err = scratch.expand_migrations().unwrap_err();

    assert!(err.contains("0003_tags.sql comes after a gap"), "{err}");
    assert!(err.contains("so it is 0002"), "{err}");
}

#[test]
fn two_files_with_one_number_fail_the_compile() {
    let scratch = Scratch::new("migrations-twice");
    scratch.write_migration("0001_notes.sql", NOTES);
    scratch.write_migration("0002_tags.sql", "SELECT 1;");
    scratch.write_migration("0002_pins.sql", "SELECT 2;");

    let err = scratch.expand_migrations().unwrap_err();

    assert!(err.contains("two files are numbered 0002"), "{err}");
}

#[test]
fn a_file_with_no_number_in_front_is_refused_with_the_shape_it_needs() {
    let scratch = Scratch::new("migrations-unnumbered");
    scratch.write_migration("notes.sql", NOTES);

    let err = scratch.expand_migrations().unwrap_err();

    assert!(
        err.contains("notes.sql is not named <number>_<name>.sql"),
        "{err}"
    );
}

#[test]
fn a_crate_with_no_folder_or_an_empty_one_is_told_where_the_first_file_goes() {
    let scratch = Scratch::new("migrations-missing");

    let missing = scratch.expand_migrations().unwrap_err();
    scratch.write_migration(LOCK, "");
    let empty = scratch.expand_migrations().unwrap_err();

    assert!(missing.contains("no migrations/ folder"), "{missing}");
    assert!(empty.contains("holds no .sql file"), "{empty}");
    assert!(expansion(None).unwrap_err().contains("CARGO_MANIFEST_DIR"));
    assert!(expansion(Some(String::new()))
        .unwrap_err()
        .contains("no parent dir"));
}

#[test]
fn a_locked_file_that_changed_fails_the_compile_and_says_to_add_a_new_one() {
    let scratch = Scratch::new("migrations-edited");
    scratch.write_migration("0001_notes.sql", NOTES);
    locked(&scratch, &["0001_notes.sql"]);
    scratch.write_migration(
        "0001_notes.sql",
        "CREATE TABLE notes (id TEXT, body TEXT);\n",
    );

    let err = scratch.expand_migrations().unwrap_err();

    assert!(
        err.contains("migrations/0001_notes.sql changed after"),
        "{err}"
    );
    assert!(err.contains("a new file, 0002_<name>.sql"), "{err}");
}

#[test]
fn a_locked_file_that_was_removed_fails_the_compile() {
    let scratch = Scratch::new("migrations-removed");
    scratch.write_migration("0001_notes.sql", NOTES);
    scratch.write_migration("0002_tags.sql", "SELECT 1;");
    locked(&scratch, &["0001_notes.sql", "0002_tags.sql"]);
    std::fs::remove_file(scratch.migration("0002_tags.sql")).unwrap();

    let err = scratch.expand_migrations().unwrap_err();

    assert!(err.contains("migrations/0002_tags.sql is locked"), "{err}");
}

#[test]
fn a_file_the_lock_does_not_name_yet_compiles_and_the_lock_rebuilds_the_crate() {
    let scratch = Scratch::new("migrations-unlocked");
    scratch.write_migration("0001_notes.sql", NOTES);
    locked(&scratch, &["0001_notes.sql"]);
    scratch.write_migration("0002_tags.sql", "SELECT 1;");

    let out = scratch.expand_migrations().unwrap();

    let lock = scratch.migration(LOCK).to_string_lossy().into_owned();
    assert!(out.contains(&format!("include_bytes!({lock:?})")), "{out}");
    assert!(out.contains("\"0002_tags\""), "{out}");
}

#[test]
fn a_file_hashes_the_same_whichever_line_endings_it_was_checked_out_with() {
    let unix = digest(NOTES.as_bytes());

    let windows = digest(NOTES.replace('\n', "\r\n").as_bytes());

    assert_eq!(unix, NOTES_SHA256);
    assert_eq!(windows, NOTES_SHA256);
}
