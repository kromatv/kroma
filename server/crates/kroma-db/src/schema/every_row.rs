use std::collections::BTreeMap;

use rusqlite::types::Value;
use rusqlite::{params_from_iter, Connection};

use super::history::RELEASES;
use super::CORE;

const ROWS: i64 = 3;
const DROPPED_CACHES: &[&str] = &["acq_tmdb"];
const HASHED: &[(&str, &str)] = &[
    ("access_tokens", "token"),
    ("sessions", "access_token"),
    ("sessions", "token"),
];

type Row = BTreeMap<String, Value>;

struct Column {
    name: String,
    kind: String,
    holds: String,
}

struct Release {
    conn: Connection,
    kept: BTreeMap<String, Vec<Row>>,
}

impl Release {
    fn filled(schema: &str) -> Self {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(schema).unwrap();
        conn.pragma_update(None, "foreign_keys", false).unwrap();
        for table in tables(&conn) {
            fill(&conn, &table);
        }
        conn.pragma_update(None, "foreign_keys", true).unwrap();
        assert!(!conn
            .prepare("PRAGMA foreign_key_check")
            .unwrap()
            .exists([])
            .unwrap());
        let kept = every_row(&conn);
        Self { conn, kept }
    }

    fn lost_by_upgrading(mut self) -> Vec<String> {
        kroma_sqlite::migrate(&mut self.conn, &CORE, None).unwrap();
        let now = every_row(&self.conn);
        let rows = self.kept.into_iter();
        rows.filter(|(table, _)| !DROPPED_CACHES.contains(&table.as_str()))
            .flat_map(|(table, kept)| {
                let left = now.get(&table).cloned().unwrap_or_default();
                let missing = kept.into_iter().filter(move |row| !holds(&left, row));
                missing.map(move |row| format!("{table}: {row:?}"))
            })
            .collect()
    }
}

fn holds(left: &[Row], row: &Row) -> bool {
    left.iter().any(|now| {
        let mut shared = row
            .iter()
            .filter_map(|(name, was)| Some((was, now.get(name)?)));
        shared.all(|(was, is)| was == is)
    })
}

fn every_row(conn: &Connection) -> BTreeMap<String, Vec<Row>> {
    let all = tables(conn).into_iter();
    all.map(|table| (table.clone(), rows(conn, &table)))
        .collect()
}

fn tables(conn: &Connection) -> Vec<String> {
    let mut asked = conn
        .prepare(
            "SELECT name FROM pragma_table_list
             WHERE schema = 'main' AND type = 'table' AND name NOT LIKE 'sqlite_%'",
        )
        .unwrap();
    let found = asked.query_map([], |row| row.get(0)).unwrap();
    found.map(Result::unwrap).collect()
}

fn columns(conn: &Connection, table: &str) -> Vec<Column> {
    let mut asked = conn
        .prepare(
            "SELECT c.name, upper(c.type), COALESCE(f.\"table\" || ' ' || COALESCE(f.\"to\", 'id'), ?1 || ' ' || c.name)
             FROM pragma_table_xinfo(?1) c
             LEFT JOIN pragma_foreign_key_list(?1) f ON f.\"from\" = c.name
             WHERE c.hidden = 0",
        )
        .unwrap();
    let found = asked.query_map([table], |row| {
        Ok(Column {
            name: row.get(0)?,
            kind: row.get(1)?,
            holds: row.get(2)?,
        })
    });
    found.unwrap().map(Result::unwrap).collect()
}

fn quoted(columns: &[Column]) -> String {
    let names = columns.iter().map(|column| format!("\"{}\"", column.name));
    names.collect::<Vec<_>>().join(", ")
}

fn rows(conn: &Connection, table: &str) -> Vec<Row> {
    let mut columns = columns(conn, table);
    columns.retain(|column| !HASHED.contains(&(table, &column.name)));
    let sql = format!("SELECT {} FROM {table}", quoted(&columns));
    let mut asked = conn.prepare(&sql).unwrap();
    let found = asked.query_map([], |row| {
        let cells = columns.iter().enumerate();
        cells
            .map(|(at, column)| Ok((column.name.clone(), row.get(at)?)))
            .collect()
    });
    found.unwrap().map(Result::unwrap).collect()
}

fn made_up(column: &Column, at: i64) -> Value {
    match column.kind.as_str() {
        "INTEGER" => Value::Integer(at % 2),
        "REAL" => Value::Real(at as f64 / 2.0),
        "BLOB" => Value::Blob(at.to_le_bytes().to_vec()),
        _ => Value::Text(format!("\"{} {at}\"", column.holds)),
    }
}

fn fill(conn: &Connection, table: &str) {
    let columns = columns(conn, table);
    let places = vec!["?"; columns.len()].join(", ");
    let sql = format!(
        "INSERT OR IGNORE INTO {table} ({}) VALUES ({places})",
        quoted(&columns)
    );
    let made = (1..=ROWS)
        .filter_map(|at| {
            let values = columns.iter().map(|column| made_up(column, at));
            conn.execute(&sql, params_from_iter(values)).ok()
        })
        .sum::<usize>();
    assert!(made > 0, "no row could be made up for {table}");
}

#[test]
fn an_upgrade_loses_no_row_and_no_value_a_release_kept() {
    for (release, schema) in RELEASES {
        let lost = Release::filled(schema).lost_by_upgrading();

        assert!(lost.is_empty(), "{release} loses {lost:#?}");
    }
}
