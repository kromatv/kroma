use crate::testing::connection;
use crate::types::ValueRef;
use crate::{Connection, Error};

fn three_names() -> Connection {
    let conn = connection();
    conn.execute_batch("INSERT INTO t (name) VALUES ('a'), ('b'), ('c')")
        .unwrap();
    conn
}

#[test]
fn an_insert_answers_the_rowid_it_was_given() {
    let conn = connection();
    let mut statement = conn
        .prepare_cached("INSERT INTO t (name) VALUES (?1)")
        .unwrap();

    let first = statement.insert(["a"]).unwrap();
    let second = statement.insert(["b"]).unwrap();

    assert_eq!((first, second), (1, 2));
}

#[test]
fn a_statement_run_again_binds_only_its_new_parameters() {
    let conn = three_names();
    let mut statement = conn.prepare("DELETE FROM t WHERE name = ?1").unwrap();

    let missing = statement.execute(["z"]).unwrap();
    let found = statement.execute(["b"]).unwrap();

    assert_eq!((missing, found), (0, 1));
}

#[test]
fn a_statement_knows_its_columns_once_it_has_run() {
    let conn = three_names();
    let mut statement = conn.prepare("SELECT id, name AS title FROM t").unwrap();

    let before = statement.column_count();
    statement.query([]).unwrap();

    assert_eq!(before, 0);
    assert_eq!(statement.column_count(), 2);
    assert_eq!(statement.column_names(), ["id", "title"]);
}

#[test]
fn a_row_exists_only_where_one_answers() {
    let conn = three_names();
    let mut statement = conn.prepare("SELECT 1 FROM t WHERE name = ?1").unwrap();

    let there = statement.exists(["a"]).unwrap();
    let missing = statement.exists(["z"]).unwrap();

    assert!(there);
    assert!(!missing);
}

#[test]
fn rows_already_queried_can_still_be_mapped() {
    let conn = three_names();
    let mut statement = conn.prepare("SELECT name FROM t ORDER BY id").unwrap();

    let names: Vec<String> = statement
        .query([])
        .unwrap()
        .mapped(|row| row.get(0))
        .collect::<crate::Result<_>>()
        .unwrap();

    assert_eq!(names, ["a", "b", "c"]);
}

#[derive(Debug, PartialEq)]
enum Refusal {
    Unwanted(String),
    Database(String),
}

impl From<Error> for Refusal {
    fn from(error: Error) -> Self {
        Self::Database(error.to_string())
    }
}

fn wanted(name: String) -> Result<String, Refusal> {
    if name == "b" {
        return Err(Refusal::Unwanted(name));
    }
    Ok(name)
}

#[test]
fn a_caller_with_its_own_error_gets_both_its_own_and_the_databases() {
    let conn = three_names();
    let mut statement = conn.prepare("SELECT name FROM t ORDER BY id").unwrap();

    let own: Vec<_> = statement
        .query_and_then([], |row| wanted(row.get("name")?))
        .unwrap()
        .collect();
    let database: Vec<_> = statement
        .query([])
        .unwrap()
        .and_then(|row| wanted(row.get("title")?))
        .take(1)
        .collect();

    assert_eq!(
        own,
        [
            Ok("a".to_string()),
            Err(Refusal::Unwanted("b".to_string())),
            Ok("c".to_string()),
        ]
    );
    assert_eq!(
        database,
        [Err(Refusal::Database(
            "Invalid column name: title".to_string()
        ))]
    );
}

#[test]
fn a_column_is_found_by_its_name_in_any_case() {
    let conn = three_names();

    let name: String = conn
        .query_row("SELECT id, name FROM t", [], |row| {
            Ok(row.get_unwrap("NAME"))
        })
        .unwrap();

    assert_eq!(name, "a");
}

#[test]
fn a_column_that_is_not_there_is_named_in_the_error() {
    let conn = three_names();

    let (past_the_end, unknown) = conn
        .query_row("SELECT id, name FROM t", [], |row| {
            Ok((row.get::<_, i64>(2), row.get::<_, i64>("size")))
        })
        .unwrap();

    assert!(matches!(past_the_end, Err(Error::InvalidColumnIndex(2))));
    assert!(matches!(unknown, Err(Error::InvalidColumnName(name)) if name == "size"));
}

#[test]
fn a_column_is_borrowed_without_a_conversion() {
    let conn = three_names();

    let (name_is_text, missing) = conn
        .query_row("SELECT name FROM t", [], |row| {
            Ok((
                row.get_ref(0)? == ValueRef::Text(b"a"),
                row.get_ref(1).is_err(),
            ))
        })
        .unwrap();

    assert!(name_is_text);
    assert!(missing);
}

#[test]
fn a_number_too_large_for_its_type_names_the_column_and_the_value() {
    let conn = connection();

    let read = conn.query_row("SELECT 1, 300", [], |row| row.get::<_, u8>(1));

    assert!(matches!(read, Err(Error::IntegralValueOutOfRange(1, 300))));
}

#[test]
fn a_row_that_is_not_there_is_an_error_a_caller_can_tell_apart() {
    let conn = connection();

    let read = conn.query_row("SELECT id FROM t", [], |row| row.get::<_, i64>(0));

    assert!(matches!(read, Err(Error::QueryReturnedNoRows)));
}
