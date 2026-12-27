use serde::Deserialize;

use crate::testing::{ctx, StubHost};
use crate::Ctx;

#[derive(Debug, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Note {
    id: i64,
    body: String,
    pinned: bool,
    created_at: i64,
    tag: Option<String>,
}

#[derive(Debug, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Mood {
    Glad,
    Sad,
}

#[derive(Debug, Deserialize, PartialEq)]
struct Line(String, i64);

#[derive(Debug, Deserialize, PartialEq)]
struct NoteId(i64);

#[derive(Debug, Deserialize, PartialEq)]
struct Nothing;

async fn notes() -> Ctx {
    let notes = ctx(StubHost::with_db("kroma-database"));
    notes
        .store()
        .run(|conn| {
            conn.execute_batch(
                "CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL, \
                 pinned INTEGER NOT NULL, created_at INTEGER NOT NULL, tag TEXT, mood TEXT);
                 INSERT INTO notes VALUES (1, 'rewatch the ending', 1, 100, NULL, 'glad');
                 INSERT INTO notes VALUES (2, 'skip the intro', 0, 200, 'tip', 'sad');",
            )?;
            Ok(())
        })
        .await
        .unwrap();
    notes
}

#[tokio::test]
async fn a_row_fills_a_struct_by_column_name_whatever_its_case() {
    let notes = notes().await;

    let found: Vec<Note> = notes
        .store()
        .all(
            "SELECT id, body, pinned, created_at, tag FROM notes ORDER BY id",
            (),
        )
        .await
        .unwrap();

    assert_eq!(
        found,
        [
            Note {
                id: 1,
                body: "rewatch the ending".into(),
                pinned: true,
                created_at: 100,
                tag: None,
            },
            Note {
                id: 2,
                body: "skip the intro".into(),
                pinned: false,
                created_at: 200,
                tag: Some("tip".into()),
            },
        ]
    );
}

#[tokio::test]
async fn a_module_s_database_hands_out_plain_connections_too() {
    let notes = notes().await;

    let conn = notes.store().get().unwrap();

    let read = conn.query_row("SELECT COUNT(*) FROM notes", (), |row| row.get(0));
    assert_eq!(read, Ok(2));
}

#[tokio::test]
async fn a_tuple_takes_the_columns_in_order() {
    let notes = notes().await;

    let found: (String, i64) = notes
        .store()
        .one("SELECT body, created_at FROM notes WHERE id = ?1", (2,))
        .await
        .unwrap();

    assert_eq!(found, ("skip the intro".to_string(), 200));
}

#[tokio::test]
async fn a_list_longer_than_one_statement_takes_is_read_whole() {
    let notes = notes().await;
    let asked: Vec<String> = (0..1200).map(|id| id.to_string()).collect();
    let sql = "SELECT body FROM notes WHERE id IN ({listed})";

    let found: Vec<String> = notes.store().all_among(sql, &asked).await.unwrap();
    let none: Vec<String> = notes.store().all_among(sql, &[]).await.unwrap();

    assert_eq!(found, ["rewatch the ending", "skip the intro"]);
    assert!(none.is_empty());
}

#[tokio::test]
async fn a_single_column_reads_as_a_value() {
    let notes = notes().await;

    let count: i64 = notes
        .store()
        .one("SELECT count(*) FROM notes", ())
        .await
        .unwrap();
    let mood: Mood = notes
        .store()
        .one("SELECT mood FROM notes WHERE id = ?1", [1])
        .await
        .unwrap();

    assert_eq!((count, mood), (2, Mood::Glad));
}

#[tokio::test]
async fn no_row_is_none_for_optional_and_a_404_for_one() {
    let notes = notes().await;

    let optional: Option<i64> = notes
        .store()
        .optional("SELECT id FROM notes WHERE id = ?1", [9])
        .await
        .unwrap();
    let one = notes
        .store()
        .one::<i64>("SELECT id FROM notes WHERE id = ?1", [9])
        .await;

    assert_eq!(optional, None);
    assert_eq!(one.unwrap_err().status(), axum::http::StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn execute_answers_how_many_rows_changed() {
    let notes = notes().await;

    let changed = notes
        .store()
        .execute("UPDATE notes SET pinned = 1 WHERE pinned = ?1", (0,))
        .await
        .unwrap();

    assert_eq!(changed, 1);
}

#[tokio::test]
async fn a_row_that_does_not_fit_fails_as_an_internal_error() {
    let notes = notes().await;

    let misread = notes
        .store()
        .all::<i64>("SELECT id, body FROM notes", ())
        .await;

    assert_eq!(
        misread.unwrap_err().status(),
        axum::http::StatusCode::INTERNAL_SERVER_ERROR
    );
}

#[tokio::test]
async fn a_row_read_without_a_shape_is_a_map_of_its_columns() {
    let notes = notes().await;

    let found: serde_json::Value = notes
        .store()
        .one(
            "SELECT id, tag, 0.5 AS weight FROM notes WHERE id = ?1",
            [1],
        )
        .await
        .unwrap();

    assert_eq!(
        found,
        serde_json::json!({ "id": 1, "tag": null, "weight": 0.5 })
    );
}

#[tokio::test]
async fn a_tuple_struct_takes_the_columns_in_order() {
    let notes = notes().await;

    let found: Line = notes
        .store()
        .one("SELECT body, created_at FROM notes WHERE id = ?1", [2])
        .await
        .unwrap();

    assert_eq!(found, Line("skip the intro".into(), 200));
}

#[tokio::test]
async fn a_newtype_struct_takes_the_single_column() {
    let notes = notes().await;

    let found: NoteId = notes
        .store()
        .one("SELECT id FROM notes WHERE id = ?1", [2])
        .await
        .unwrap();

    assert_eq!(found, NoteId(2));
}

#[tokio::test]
async fn a_null_column_fills_a_unit_struct() {
    let notes = notes().await;

    let found: Nothing = notes
        .store()
        .one("SELECT tag FROM notes WHERE id = ?1", [1])
        .await
        .unwrap();

    assert_eq!(found, Nothing);
}

#[tokio::test]
async fn a_blob_of_text_reads_as_a_string() {
    let notes = notes().await;

    let found: String = notes
        .store()
        .one("SELECT CAST(body AS BLOB) FROM notes WHERE id = ?1", [1])
        .await
        .unwrap();

    assert_eq!(found, "rewatch the ending");
}

#[tokio::test]
async fn a_column_that_is_not_an_integer_does_not_fill_a_bool() {
    let notes = notes().await;

    let misread = notes
        .store()
        .one::<bool>("SELECT body FROM notes WHERE id = ?1", [1])
        .await;

    assert_eq!(
        misread.unwrap_err().status(),
        axum::http::StatusCode::INTERNAL_SERVER_ERROR
    );
}

#[tokio::test]
async fn a_column_that_is_not_text_does_not_fill_an_enum() {
    let notes = notes().await;

    let misread = notes
        .store()
        .one::<Mood>("SELECT id FROM notes WHERE id = ?1", [1])
        .await;

    assert_eq!(
        misread.unwrap_err().status(),
        axum::http::StatusCode::INTERNAL_SERVER_ERROR
    );
}

#[tokio::test]
async fn a_statement_that_fails_on_a_row_fails_as_an_internal_error() {
    let notes = notes().await;

    let failed = notes
        .store()
        .all::<String>("SELECT json(body) FROM notes", ())
        .await;

    assert_eq!(
        failed.unwrap_err().status(),
        axum::http::StatusCode::INTERNAL_SERVER_ERROR
    );
}

#[tokio::test]
async fn the_core_database_is_not_the_module_s_own() {
    let notes = notes().await;

    let tables: Vec<String> = notes
        .db()
        .all("SELECT name FROM sqlite_master WHERE type = 'table'", ())
        .await
        .unwrap();

    assert!(tables.is_empty());
}
