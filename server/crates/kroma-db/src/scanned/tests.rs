use std::collections::HashSet;

use super::*;
use crate::testing::{temp_pool, TempPool};

const THINGS: Table = Table {
    name: "things",
    columns: &["id", "library", "value"],
    key: 1,
};

fn pool() -> TempPool {
    let pool = temp_pool("scanned");
    pool.get()
        .unwrap()
        .execute(
            "CREATE TABLE things (id TEXT PRIMARY KEY, library TEXT NOT NULL, value TEXT)",
            [],
        )
        .unwrap();
    pool
}

fn write(pool: &Pool, rows: &[(&str, &str, Option<&str>)], kept: &[&str]) -> usize {
    let kept: HashSet<String> = kept.iter().map(ToString::to_string).collect();
    let table = Rewrite {
        table: &THINGS,
        kept: &kept,
    };
    rewrite(pool, table, rows.iter().copied()).unwrap()
}

fn stored(pool: &Pool) -> Vec<(i64, String, Option<String>)> {
    let conn = pool.get().unwrap();
    let mut stmt = conn
        .prepare("SELECT rowid, id, value FROM things ORDER BY id")
        .unwrap();
    stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .unwrap()
        .collect::<rusqlite::Result<_>>()
        .unwrap()
}

#[test]
fn a_rewrite_of_what_is_stored_writes_nothing() {
    let pool = pool();
    let rows = [("a", "lib", Some("one")), ("b", "lib", None)];
    write(&pool, &rows, &[]);
    let before = stored(&pool);

    let written = write(&pool, &rows, &[]);

    assert_eq!(written, 0);
    assert_eq!(stored(&pool), before);
}

#[test]
fn only_the_row_that_changed_is_written_again() {
    let pool = pool();
    write(
        &pool,
        &[("a", "lib", Some("one")), ("b", "lib", Some("two"))],
        &[],
    );
    let before = stored(&pool);

    let written = write(&pool, &[("a", "lib", Some("one")), ("b", "lib", None)], &[]);

    let after = stored(&pool);
    assert_eq!(written, 1);
    assert_eq!(after[0], before[0]);
    assert_eq!(after[1].2, None);
}

#[test]
fn a_row_the_scan_did_not_find_goes_unless_its_library_is_kept() {
    let pool = pool();
    let rows = [("a", "lib", None), ("b", "lib", None), ("c", "nas", None)];
    write(&pool, &rows, &[]);

    write(&pool, &[("a", "lib", None)], &["nas"]);

    let ids: Vec<String> = stored(&pool).into_iter().map(|row| row.1).collect();
    assert_eq!(ids, ["a", "c"]);
}

#[test]
fn a_key_found_twice_keeps_the_last_and_is_not_written_again_next_time() {
    let pool = pool();
    let rows = [("a", "lib", Some("first")), ("a", "lib", Some("last"))];
    write(&pool, &rows, &[]);

    let written = write(&pool, &rows, &[]);

    assert_eq!(written, 0);
    assert_eq!(stored(&pool)[0].2.as_deref(), Some("last"));
}

#[test]
fn a_write_committed_while_the_scan_stages_its_rows_does_not_fail_the_rewrite() {
    let pool = pool();
    pool.get()
        .unwrap()
        .execute("INSERT INTO things VALUES ('a', 'lib', NULL)", [])
        .unwrap();
    let kept = HashSet::new();
    let table = Rewrite {
        table: &THINGS,
        kept: &kept,
    };
    let rows = [("a", "lib", Some("one"))].into_iter().inspect(|_| {
        pool.get()
            .unwrap()
            .execute("INSERT INTO things VALUES ('z', 'lib', NULL)", [])
            .unwrap();
    });

    let written = rewrite(&pool, table, rows).unwrap();

    let ids: Vec<String> = stored(&pool).into_iter().map(|row| row.1).collect();
    assert_eq!(written, 1);
    assert_eq!(ids, ["a"]);
}
