use std::path::PathBuf;

use rusqlite::Connection;

use super::super::tests::{ADD_PINNED, BASELINE, SCHEMA};
use super::super::*;

const HISTORY: Step = Step {
    name: "schema_history",
    run: Run::Sql(
        "CREATE TABLE schema_history (version INTEGER PRIMARY KEY, readable_from INTEGER NOT NULL, at INTEGER NOT NULL)",
    ),
    rebuilds: false,
};

const OLDER_BUILD: Schema<'static> = Schema {
    steps: &[HISTORY],
    readable_from: Some(1),
    ..SCHEMA
};

const NEWER_BUILD: Schema<'static> = Schema {
    steps: &[HISTORY, ADD_PINNED],
    ..OLDER_BUILD
};

fn upgraded_by(newer: &Schema<'_>) -> Connection {
    let mut conn = Connection::open_in_memory().unwrap();
    migrate(&mut conn, newer, None).unwrap();
    conn
}

fn upgrade_without_room_for_a_copy(schema: &Schema<'_>) -> (Connection, Result<Migrated>) {
    let nowhere = PathBuf::from("/no/such/folder/notes.db");
    let mut conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(BASELINE).unwrap();
    conn.pragma_update(None, "user_version", 1).unwrap();
    let migrated = migrate(&mut conn, schema, Some(&nowhere));
    (conn, migrated)
}

#[test]
fn an_older_build_opens_a_database_the_newer_one_noted_it_still_reads() {
    let mut conn = upgraded_by(&Schema {
        readable_from: Some(2),
        ..NEWER_BUILD
    });

    let opened = migrate(&mut conn, &OLDER_BUILD, None).unwrap();

    assert_eq!(opened, Migrated::Current);
    assert_eq!(user_version(&conn).unwrap(), 3);
}

#[test]
fn an_older_build_refuses_a_database_only_newer_ones_read() {
    let mut conn = upgraded_by(&Schema {
        readable_from: Some(3),
        ..NEWER_BUILD
    });

    let err = migrate(&mut conn, &OLDER_BUILD, None).unwrap_err();

    assert!(format!("{err:#}").contains("newer KROMA"), "{err:#}");
}

#[test]
fn a_database_from_a_version_nobody_noted_is_refused() {
    let mut conn = upgraded_by(&NEWER_BUILD);
    conn.pragma_update(None, "user_version", 9).unwrap();

    let opened = migrate(&mut conn, &OLDER_BUILD, None);

    assert!(opened.is_err());
}

#[test]
fn an_upgrade_older_builds_still_read_goes_on_without_a_copy() {
    let (_, migrated) = upgrade_without_room_for_a_copy(&NEWER_BUILD);

    assert_eq!(migrated.unwrap(), Migrated::Upgraded { from: 1, to: 3 });
}

#[test]
fn an_upgrade_that_cannot_be_undone_is_refused_without_a_copy() {
    let breaking = [
        Schema {
            readable_from: Some(3),
            ..NEWER_BUILD
        },
        Schema {
            readable_from: None,
            ..NEWER_BUILD
        },
    ];

    for schema in &breaking {
        let (conn, migrated) = upgrade_without_room_for_a_copy(schema);

        let err = migrated.unwrap_err();
        assert!(format!("{err:#}").contains("free some space"), "{err:#}");
        assert_eq!(user_version(&conn).unwrap(), 1);
    }
}
