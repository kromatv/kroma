use std::collections::HashMap;
use std::path::Path;
use std::sync::{Mutex, OnceLock};

use real_rusqlite::types::Value as RealValue;

use crate::types::Value;
use crate::{Backend, Connection, Failure, Outcome, set_backend};

pub(crate) const REFUSED: &str = "somebody-elses.sqlite";
const SQLITE_AUTH: i32 = 23;

static DATABASE: OnceLock<OnARealDatabase> = OnceLock::new();

#[derive(Default)]
struct OnARealDatabase {
    connections: Mutex<HashMap<u32, real_rusqlite::Connection>>,
    batches: Mutex<HashMap<u32, Vec<String>>>,
    next: Mutex<u32>,
}

impl OnARealDatabase {
    fn note(&self, connection: u32, batch: &str) {
        let mut batches = self.batches.lock().unwrap();
        batches
            .entry(connection)
            .or_default()
            .push(batch.to_string());
    }
}

fn failure_of(error: real_rusqlite::Error) -> Failure {
    let code = error.sqlite_error().map_or(1, |e| e.extended_code);
    Failure {
        code,
        message: error.to_string(),
    }
}

fn real_of(value: Value) -> RealValue {
    match value {
        Value::Null => RealValue::Null,
        Value::Integer(i) => RealValue::Integer(i),
        Value::Real(r) => RealValue::Real(r),
        Value::Text(t) => RealValue::Text(t),
        Value::Blob(b) => RealValue::Blob(b),
    }
}

fn value_of(value: RealValue) -> Value {
    match value {
        RealValue::Null => Value::Null,
        RealValue::Integer(i) => Value::Integer(i),
        RealValue::Real(r) => Value::Real(r),
        RealValue::Text(t) => Value::Text(t),
        RealValue::Blob(b) => Value::Blob(b),
    }
}

impl Backend for OnARealDatabase {
    fn open(&self, path: &str) -> Result<u32, Failure> {
        if path == REFUSED {
            return Err(Failure {
                code: SQLITE_AUTH,
                message: format!("{path} is not this module's"),
            });
        }
        let connection = real_rusqlite::Connection::open_in_memory().map_err(failure_of)?;
        let mut next = self.next.lock().unwrap();
        *next += 1;
        self.connections.lock().unwrap().insert(*next, connection);
        Ok(*next)
    }

    fn close(&self, connection: u32) {
        self.connections.lock().unwrap().remove(&connection);
    }

    fn run(
        &self,
        connection: u32,
        statement: &str,
        params: Vec<Value>,
    ) -> Result<Outcome, Failure> {
        let connections = self.connections.lock().unwrap();
        let conn = &connections[&connection];
        let mut prepared = conn.prepare(statement).map_err(failure_of)?;
        let columns: Vec<String> = prepared
            .column_names()
            .iter()
            .map(ToString::to_string)
            .collect();
        let bound = real_rusqlite::params_from_iter(params.into_iter().map(real_of));
        let rows = prepared
            .query_map(bound, |row| values_of(row, columns.len()))
            .and_then(Iterator::collect)
            .map_err(failure_of)?;
        Ok(Outcome {
            columns,
            rows,
            changes: conn.changes(),
            last_insert_rowid: conn.last_insert_rowid(),
        })
    }

    fn batch(&self, connection: u32, statements: &str) -> Result<(), Failure> {
        self.note(connection, statements);
        let connections = self.connections.lock().unwrap();
        connections[&connection]
            .execute_batch(statements)
            .map_err(failure_of)
    }

    fn snapshot(&self, connection: u32, target: &str) -> Result<(), Failure> {
        self.note(connection, &format!("snapshot to {target}"));
        Ok(())
    }
}

fn values_of(row: &real_rusqlite::Row<'_>, width: usize) -> real_rusqlite::Result<Vec<Value>> {
    (0..width).map(|at| row.get(at).map(value_of)).collect()
}

fn database() -> &'static OnARealDatabase {
    let database = DATABASE.get_or_init(OnARealDatabase::default);
    set_backend(database);
    database
}

pub(crate) fn open(path: &str) -> crate::Result<Connection> {
    database();
    Connection::open(Path::new(path))
}

pub(crate) fn connection() -> Connection {
    let conn = open("anything.sqlite").unwrap();
    conn.execute_batch(
        "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT UNIQUE, size REAL, raw BLOB)",
    )
    .unwrap();
    conn
}

pub(crate) fn batches_after_the_schema(connection: u32) -> Vec<String> {
    database().batches.lock().unwrap()[&connection][1..].to_vec()
}

pub(crate) fn is_open(connection: u32) -> bool {
    database()
        .connections
        .lock()
        .unwrap()
        .contains_key(&connection)
}
