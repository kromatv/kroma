use super::*;
use crate::Pool;
use crate::testing::{TempPool, temp_pool};

const MODULE: &str = "tv.example.own";

fn grant(read: &[&str], write: &[&str]) -> Grant {
    Grant {
        read: read.iter().map(ToString::to_string).collect(),
        write: write.iter().map(ToString::to_string).collect(),
    }
}

#[test]
fn a_grant_round_trips_through_the_manifest_shape() {
    let g: Grant =
        serde_json::from_str(r#"{ "read": ["requests", "users.username"], "write": ["wanted"] }"#)
            .unwrap();
    assert_eq!(g.read, ["requests", "users.username"]);
    assert_eq!(g.write, ["wanted"]);
    assert_eq!(
        serde_json::from_value::<Grant>(serde_json::to_value(&g).unwrap()).unwrap(),
        g
    );
    // An absent object is the empty grant, not an error.
    assert_eq!(serde_json::from_str::<Grant>("{}").unwrap(), Grant::none());
}

#[test]
fn table_and_column_entries_for_one_table_keep_the_wider_grant() {
    let compiled = compile(&grant(&["users.username", "users"], &[]));
    assert!(allows(&compiled.read, "users", "email"));
    // Order must not matter.
    let compiled = compile(&grant(&["users", "users.username"], &[]));
    assert!(allows(&compiled.read, "users", "email"));
}

#[test]
fn a_table_name_matches_whatever_case_the_sql_used() {
    let compiled = compile(&grant(&["Requests.Title"], &[]));
    assert!(allows(&compiled.read, "requests", "title"));
    assert!(allows(&compiled.read, "REQUESTS", "TITLE"));
    assert!(!allows(&compiled.read, "requests", "status"));
}

#[test]
fn a_guarded_file_keeps_its_schema_and_refuses_to_reach_another_file() {
    let dir = kroma_testing::temp_dir("guarded-file");
    let pool = crate::open_guarded(&dir.path().join("own.sqlite"), MODULE).unwrap();
    let conn = pool.get().unwrap();
    conn.execute_batch("CREATE TABLE t (id INTEGER)").unwrap();

    let attach = conn.execute_batch("ATTACH DATABASE '/tmp/elsewhere.sqlite' AS other");
    let vacuum = conn.execute("VACUUM INTO '/tmp/elsewhere.sqlite'", []);
    let wide_open = conn.execute_batch("PRAGMA writable_schema = ON");
    let version = conn.execute_batch("PRAGMA user_version = 3");

    assert!(attach.is_err());
    assert!(vacuum.is_err());
    assert!(wide_open.is_err());
    assert!(version.is_ok());
}

fn core_with_users() -> TempPool {
    let core = temp_pool("authorizer-core");
    core.get()
        .unwrap()
        .execute_batch(
            "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, email TEXT);
             CREATE TABLE wanted (id INTEGER PRIMARY KEY, title TEXT);
             INSERT INTO users VALUES (1, 'ana', 'ana@example.com');
             INSERT INTO wanted VALUES (1, 'Dune');",
        )
        .unwrap();
    core
}

fn runs(pool: &Pool, sql: &str) -> bool {
    pool.get().unwrap().execute_batch(sql).is_ok()
}

#[test]
fn a_column_grant_reads_that_column_and_no_other() {
    let core = core_with_users();

    let scoped = core.scoped(MODULE, &grant(&["users.username"], &[]));

    assert!(runs(&scoped, "SELECT username FROM users"));
    assert!(runs(&scoped, "SELECT COUNT(*) FROM users"));
    assert!(!runs(&scoped, "SELECT email FROM users"));
    assert!(!runs(&scoped, "SELECT title FROM wanted"));
}

#[test]
fn a_whole_table_grant_writes_every_way_there_is() {
    let core = core_with_users();

    let scoped = core.scoped(MODULE, &grant(&["wanted"], &["wanted"]));

    assert!(runs(&scoped, "INSERT INTO wanted VALUES (2, 'Heat')"));
    assert!(runs(
        &scoped,
        "UPDATE wanted SET title = 'Dune 2' WHERE id = 1"
    ));
    assert!(runs(&scoped, "DELETE FROM wanted WHERE id = 2"));
    assert!(!runs(&scoped, "DELETE FROM users"));
}

#[test]
fn a_column_grant_updates_that_column_but_adds_and_removes_no_row() {
    let core = core_with_users();

    let scoped = core.scoped(MODULE, &grant(&["wanted"], &["wanted.title"]));

    assert!(runs(&scoped, "UPDATE wanted SET title = 'Dune 2'"));
    assert!(!runs(&scoped, "UPDATE wanted SET id = 7"));
    assert!(!runs(&scoped, "INSERT INTO wanted VALUES (2, 'Heat')"));
    assert!(!runs(&scoped, "DELETE FROM wanted"));
}

#[test]
fn a_read_grant_writes_nothing() {
    let core = core_with_users();

    let scoped = core.scoped(MODULE, &grant(&["wanted"], &[]));

    assert!(!runs(&scoped, "UPDATE wanted SET title = 'Dune 2'"));
}

#[test]
fn a_grant_changes_no_schema_and_opens_no_other_file() {
    let core = core_with_users();

    let scoped = core.scoped(MODULE, &grant(&["wanted"], &["wanted"]));

    assert!(!runs(&scoped, "CREATE TABLE mine (id INTEGER)"));
    assert!(!runs(&scoped, "DROP TABLE wanted"));
    assert!(!runs(&scoped, "ATTACH DATABASE ':memory:' AS other"));
    assert!(!runs(&scoped, "PRAGMA user_version = 9"));
    assert!(runs(&scoped, "SELECT name FROM sqlite_schema"));
}

#[test]
fn an_empty_grant_answers_nothing_and_a_blank_entry_adds_nothing_to_it() {
    let core = core_with_users();

    let none = core.scoped(MODULE, &Grant::none());
    let blank = core.scoped(MODULE, &grant(&["  "], &[""]));

    for scoped in [none, blank] {
        assert!(!runs(&scoped, "SELECT id FROM wanted"));
        assert!(!runs(&scoped, "SELECT id FROM users"));
    }
}

#[test]
fn a_module_reads_the_grant_its_manifest_ships() {
    let manifest = r#"{ "storage": { "core": { "read": ["wanted"] } } }"#;

    let shipped = crate::testing::grant_from_manifest(manifest);
    let silent = crate::testing::grant_from_manifest("{}");

    assert_eq!(shipped, grant(&["wanted"], &[]));
    assert_eq!(silent, Grant::none());
}

#[test]
fn a_denial_says_what_was_asked_and_of_which_table() {
    let (table_name, column_name) = ("users", "email");
    let asked = [
        (
            AuthAction::Read {
                table_name,
                column_name,
            },
            "read users.email",
        ),
        (AuthAction::Insert { table_name }, "insert into users"),
        (
            AuthAction::Update {
                table_name,
                column_name,
            },
            "update users.email",
        ),
        (AuthAction::Delete { table_name }, "delete from users"),
        (
            AuthAction::Attach {
                filename: "/data/kroma.db",
            },
            "attach /data/kroma.db",
        ),
        (
            AuthAction::Pragma {
                pragma_name: "user_version",
                pragma_value: None,
            },
            "pragma user_version",
        ),
        (AuthAction::Select, "Select"),
    ];

    for (action, said) in asked {
        assert_eq!(describe(&action), said);
    }
}

#[test]
fn a_module_loads_no_extension_into_its_own_file() {
    let load = AuthAction::Function {
        function_name: "LOAD_EXTENSION",
    };
    let count = AuthAction::Function {
        function_name: "count",
    };

    assert!(!stays_in_its_file(&load));
    assert!(stays_in_its_file(&count));
}
