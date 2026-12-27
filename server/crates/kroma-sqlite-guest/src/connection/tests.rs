use std::path::Path;
use std::time::Duration;

use crate::testing::{REFUSED, batches_after_the_schema, connection, is_open, open};
use crate::{Error, ErrorCode, TransactionBehavior};

#[test]
fn a_database_the_host_refuses_does_not_open() {
    let refused = open(REFUSED).unwrap_err();

    assert_eq!(
        refused.sqlite_error_code(),
        Some(ErrorCode::AuthorizationForStatementDenied)
    );
}

#[test]
fn a_dropped_connection_is_closed_on_the_host() {
    let conn = connection();
    let handle = conn.handle;

    drop(conn);

    assert!(!is_open(handle));
}

#[test]
fn a_write_reports_how_many_rows_it_changed() {
    let conn = connection();
    conn.execute("INSERT INTO t (name) VALUES ('a'), ('b')", [])
        .unwrap();

    let updated = conn.execute("UPDATE t SET size = ?1, raw = ?2", (1, None::<i64>)).unwrap();

    assert_eq!(updated, 2);
    assert_eq!(conn.changes(), 2);
}

#[test]
fn a_transaction_begins_with_the_locks_it_was_asked_for() {
    let mut conn = connection();

    for behavior in [
        TransactionBehavior::Deferred,
        TransactionBehavior::Immediate,
        TransactionBehavior::Exclusive,
    ] {
        conn.transaction_with_behavior(behavior)
            .unwrap()
            .commit()
            .unwrap();
    }

    assert_eq!(
        batches_after_the_schema(conn.handle),
        [
            "BEGIN DEFERRED",
            "COMMIT",
            "BEGIN IMMEDIATE",
            "COMMIT",
            "BEGIN EXCLUSIVE",
            "COMMIT",
        ]
    );
}

#[test]
fn a_transaction_rolled_back_by_hand_is_rolled_back_once() {
    let conn = connection();
    let transaction = conn.unchecked_transaction().unwrap();
    transaction
        .execute("INSERT INTO t (name) VALUES ('gone')", [])
        .unwrap();

    transaction.rollback().unwrap();

    let left: i64 = conn
        .query_row("SELECT COUNT(*) FROM t", [], |row| row.get(0))
        .unwrap();
    assert_eq!(left, 0);
    assert_eq!(
        batches_after_the_schema(conn.handle),
        ["BEGIN DEFERRED", "ROLLBACK"]
    );
}

#[test]
fn a_pragma_is_written_and_read_back_by_its_name() {
    let conn = connection();

    conn.pragma_update(None, "user_version", 4.0).unwrap();
    let version: i64 = conn
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .unwrap();

    assert_eq!(version, 4);
}

#[test]
fn a_quote_in_a_text_pragma_does_not_end_its_literal() {
    let conn = connection();

    conn.pragma_update(None, "user_version", "7'; DROP TABLE t; --")
        .unwrap();

    let tables: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_schema WHERE name = 't'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(tables, 1);
}

#[test]
fn a_pragma_takes_neither_a_null_nor_a_blob() {
    let conn = connection();

    let null = conn.pragma_update(None, "user_version", None::<i64>);
    let blob = conn.pragma_update(None, "user_version", vec![1_u8]);

    assert!(matches!(null, Err(Error::InvalidQuery)));
    assert!(matches!(blob, Err(Error::InvalidQuery)));
}

#[test]
fn a_snapshot_is_asked_of_the_host_at_the_path_given() {
    let conn = connection();

    conn.snapshot_to(Path::new("/data/own.sqlite.pre-v3"))
        .unwrap();

    assert_eq!(
        batches_after_the_schema(conn.handle),
        ["snapshot to /data/own.sqlite.pre-v3"]
    );
}

#[test]
fn a_busy_timeout_is_accepted_and_left_to_the_host() {
    let conn = connection();

    let set = conn.busy_timeout(Duration::from_secs(5));

    assert!(set.is_ok());
    assert!(batches_after_the_schema(conn.handle).is_empty());
}

#[test]
fn a_connection_never_claims_to_be_outside_a_transaction() {
    assert!(!connection().is_autocommit());
}
