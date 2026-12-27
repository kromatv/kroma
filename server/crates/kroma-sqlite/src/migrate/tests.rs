use rusqlite::Connection;

use super::*;

pub(super) const BASELINE: &str = "CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT NOT NULL)";

pub(super) const ADD_PINNED: Step = Step {
    name: "notes_pinned",
    run: Run::Sql("ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0"),
    rebuilds: false,
};

pub(super) const SCHEMA: Schema<'static> = Schema {
    name: "the test database",
    baseline: BASELINE,
    baseline_version: 1,
    steps: &[ADD_PINNED],
    legacy: Some(Legacy::Code(adopt_legacy)),
    readable_from: None,
};

const NOTES_AND_LINKS: &str = "CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT NOT NULL);
                               CREATE TABLE links (note TEXT REFERENCES notes(id));";

fn adopt_legacy(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        "ALTER TABLE notes ADD COLUMN body TEXT NOT NULL DEFAULT '';
         CREATE TABLE IF NOT EXISTS adopted (at INTEGER);
         INSERT INTO adopted VALUES (1);",
    )?;
    Ok(())
}

fn columns(conn: &Connection, table: &str) -> Vec<String> {
    conn.prepare("SELECT name FROM pragma_table_info(?1)")
        .unwrap()
        .query_map([table], |r| r.get(0))
        .unwrap()
        .collect::<rusqlite::Result<_>>()
        .unwrap()
}

fn at_version_one(baseline: &str, rows: &str) -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch("PRAGMA foreign_keys = OFF").unwrap();
    conn.execute_batch(baseline).unwrap();
    conn.execute_batch(rows).unwrap();
    conn.execute_batch("PRAGMA user_version = 1; PRAGMA foreign_keys = ON")
        .unwrap();
    conn
}

fn rebuilding(sql: &'static str) -> Step {
    Step {
        name: "rebuild_notes",
        run: Run::Sql(sql),
        rebuilds: true,
    }
}

fn count(conn: &Connection, sql: &str) -> i64 {
    conn.value(sql, []).unwrap()
}

fn read_at_run_time<'a>(steps: &'a [SqlStep<'a>]) -> Schema<'a, SqlStep<'a>> {
    Schema {
        name: "tv.kroma.notes",
        baseline: BASELINE,
        baseline_version: 1,
        steps,
        legacy: None,
        readable_from: None,
    }
}

#[test]
fn a_new_file_starts_from_the_baseline_and_runs_every_step() {
    let mut conn = Connection::open_in_memory().unwrap();

    let migrated = migrate(&mut conn, &SCHEMA, None).unwrap();

    assert_eq!(migrated, Migrated::Created);
    assert_eq!(user_version(&conn).unwrap(), 2);
    assert_eq!(columns(&conn, "notes"), ["id", "body", "pinned"]);
}

#[test]
fn an_up_to_date_database_is_left_alone() {
    let mut conn = Connection::open_in_memory().unwrap();
    migrate(&mut conn, &SCHEMA, None).unwrap();
    let cookie = count(&conn, "PRAGMA schema_version");

    let migrated = migrate(&mut conn, &SCHEMA, None).unwrap();

    assert_eq!(migrated, Migrated::Current);
    assert_eq!(count(&conn, "PRAGMA schema_version"), cookie);
}

#[test]
fn a_database_a_newer_build_wrote_is_refused() {
    let mut conn = Connection::open_in_memory().unwrap();
    migrate(&mut conn, &SCHEMA, None).unwrap();
    conn.pragma_update(None, "user_version", 9).unwrap();

    let err = migrate(&mut conn, &SCHEMA, None).unwrap_err();

    assert!(format!("{err:#}").contains("newer KROMA"), "{err:#}");
}

#[test]
fn a_database_older_than_the_baseline_is_refused() {
    let squashed = Schema {
        baseline_version: 5,
        ..SCHEMA
    };
    let mut conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(BASELINE).unwrap();
    conn.pragma_update(None, "user_version", 3).unwrap();

    let err = migrate(&mut conn, &squashed, None).unwrap_err();

    assert!(format!("{err:#}").contains("earlier release"), "{err:#}");
}

#[test]
fn a_database_from_before_versioning_is_adopted_once_and_then_takes_the_steps() {
    let mut conn = Connection::open_in_memory().unwrap();
    conn.execute_batch("CREATE TABLE notes (id TEXT PRIMARY KEY)")
        .unwrap();

    let first = migrate(&mut conn, &SCHEMA, None).unwrap();
    let second = migrate(&mut conn, &SCHEMA, None).unwrap();

    assert_eq!(first, Migrated::Upgraded { from: 0, to: 2 });
    assert_eq!(second, Migrated::Current);
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM adopted"), 1);
    assert_eq!(columns(&conn, "notes"), ["id", "body", "pinned"]);
}

#[test]
fn a_database_from_before_versioning_is_refused_when_nothing_can_adopt_it() {
    let strict = Schema {
        legacy: None,
        ..SCHEMA
    };
    let mut conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(BASELINE).unwrap();

    let err = migrate(&mut conn, &strict, None).unwrap_err();

    assert!(format!("{err:#}").contains("no schema version"), "{err:#}");
}

#[test]
fn a_database_that_took_a_step_already_takes_only_the_ones_after_it() {
    let next = Schema {
        steps: &[
            ADD_PINNED,
            Step {
                name: "notes_tag",
                run: Run::Sql("ALTER TABLE notes ADD COLUMN tag TEXT"),
                rebuilds: false,
            },
        ],
        ..SCHEMA
    };
    let mut conn = Connection::open_in_memory().unwrap();
    migrate(&mut conn, &SCHEMA, None).unwrap();

    let migrated = migrate(&mut conn, &next, None).unwrap();

    assert_eq!(migrated, Migrated::Upgraded { from: 2, to: 3 });
    assert_eq!(columns(&conn, "notes"), ["id", "body", "pinned", "tag"]);
}

#[test]
fn a_failing_step_undoes_the_steps_before_it() {
    let broken = Schema {
        steps: &[
            ADD_PINNED,
            Step {
                name: "broken",
                run: Run::Sql("DELETE FROM notes; SELECT * FROM missing"),
                rebuilds: false,
            },
        ],
        ..SCHEMA
    };
    let mut conn = at_version_one(BASELINE, "INSERT INTO notes VALUES ('kept', 'a')");

    let err = migrate(&mut conn, &broken, None).unwrap_err();

    assert!(format!("{err:#}").contains("step 3 (broken)"), "{err:#}");
    assert_eq!(user_version(&conn).unwrap(), 1);
    assert_eq!(columns(&conn, "notes"), ["id", "body"]);
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM notes"), 1);
}

#[test]
fn a_new_file_whose_step_fails_is_left_empty() {
    let broken = Schema {
        steps: &[Step {
            name: "broken",
            run: Run::Sql("SELECT * FROM missing"),
            rebuilds: false,
        }],
        ..SCHEMA
    };
    let mut conn = Connection::open_in_memory().unwrap();

    migrate(&mut conn, &broken, None).unwrap_err();

    assert!(is_new(&conn, user_version(&conn).unwrap()).unwrap());
}

#[test]
fn a_rebuild_runs_without_foreign_keys_and_refuses_to_leave_a_row_dangling() {
    let rebuild = Schema {
        baseline: NOTES_AND_LINKS,
        steps: &[
            ADD_PINNED,
            rebuilding(
                "CREATE TABLE notes_new (id TEXT PRIMARY KEY, body TEXT);
                 INSERT INTO notes_new SELECT id, body FROM notes WHERE id <> 'gone';
                 DROP TABLE notes;
                 ALTER TABLE notes_new RENAME TO notes;",
            ),
        ],
        ..SCHEMA
    };
    let rows = "INSERT INTO notes VALUES ('kept', 'a'), ('gone', 'b');
                INSERT INTO links VALUES ('gone');";
    let mut conn = at_version_one(NOTES_AND_LINKS, rows);

    let err = migrate(&mut conn, &rebuild, None).unwrap_err();

    assert!(
        format!("{err:#}").contains("rows point at a row"),
        "{err:#}"
    );
    assert_eq!(user_version(&conn).unwrap(), 1);
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM notes"), 2);
    assert_eq!(count(&conn, "PRAGMA foreign_keys"), 1);
}

#[test]
fn a_rebuild_is_not_refused_for_a_row_that_dangled_before_it() {
    let rebuild = Schema {
        baseline: NOTES_AND_LINKS,
        steps: &[rebuilding(
            "CREATE TABLE notes_new (id TEXT PRIMARY KEY, body TEXT);
             INSERT INTO notes_new SELECT id, body FROM notes;
             DROP TABLE notes;
             ALTER TABLE notes_new RENAME TO notes;",
        )],
        ..SCHEMA
    };
    let rows = "INSERT INTO notes VALUES ('kept', 'a');
                INSERT INTO links VALUES ('kept'), ('never-there');";
    let mut conn = at_version_one(NOTES_AND_LINKS, rows);

    migrate(&mut conn, &rebuild, None).unwrap();

    assert_eq!(user_version(&conn).unwrap(), 2);
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM links"), 2);
    assert_eq!(count(&conn, "PRAGMA foreign_keys"), 1);
}

#[test]
fn a_step_read_at_run_time_applies_like_one_compiled_in() {
    let steps = [SqlStep {
        name: "0002_notes_pinned",
        sql: "ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0",
        rebuilds: false,
    }];
    let mut conn = Connection::open_in_memory().unwrap();

    let migrated = migrate(&mut conn, &read_at_run_time(&steps), None).unwrap();

    assert_eq!(migrated, Migrated::Created);
    assert_eq!(columns(&conn, "notes"), ["id", "body", "pinned"]);
}

#[test]
fn a_step_that_fails_names_the_file_it_was_read_from() {
    let steps = [SqlStep {
        name: "0002_broken",
        sql: "SELECT * FROM missing",
        rebuilds: false,
    }];
    let mut conn = Connection::open_in_memory().unwrap();

    let err = migrate(&mut conn, &read_at_run_time(&steps), None).unwrap_err();

    let message = format!("{err:#}");
    assert!(message.contains("tv.kroma.notes step 2 (0002_broken) failed"));
}

#[test]
fn a_baseline_that_is_no_sql_is_refused_in_its_schema_s_name() {
    let broken = Schema {
        baseline: "CREATE TABL",
        ..SCHEMA
    };
    let mut conn = Connection::open_in_memory().unwrap();

    let err = migrate(&mut conn, &broken, None).unwrap_err();

    assert_eq!(
        err.to_string(),
        "the test database could not create its baseline"
    );
}
