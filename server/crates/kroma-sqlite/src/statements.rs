//! One statement on a connection already checked out, as
//! [`Pool`](crate::Pool) runs one on a connection of its own.

use rusqlite::types::FromSql;
use rusqlite::{params_from_iter, Connection, OptionalExtension, Params, Result, Row, ToSql};

/// Chunk size for `IN (...)` id lists: comfortably under SQLite's bound-variable
/// limit while keeping the query count per batch effectively constant.
pub const IN_CHUNK: usize = 800;

/// The `?,?,…` that binds `count` values in an `IN (…)`.
pub fn placeholders(count: usize) -> String {
    vec!["?"; count].join(",")
}

/// The reads and writes a connection already checked out has beside its own.
pub trait Statements {
    /// The first column of the first row `sql` returns; an error when it returns none.
    fn value<T: FromSql>(&self, sql: &str, params: impl Params) -> Result<T>;

    /// The same, or `None` when it returns none.
    fn optional_value<T: FromSql>(&self, sql: &str, params: impl Params) -> Result<Option<T>> {
        self.value(sql, params).optional()
    }

    /// The first column of every row `sql` returns, collected into `C`.
    fn column<T: FromSql, C: FromIterator<T>>(&self, sql: &str, params: impl Params) -> Result<C> {
        self.query_map(sql, params, |row| row.get(0))
    }

    /// Every row `sql` returns, through `map`, collected into `C`.
    fn query_map<T, C, P, F>(&self, sql: &str, params: P, map: F) -> Result<C>
    where
        C: FromIterator<T>,
        P: Params,
        F: FnMut(&Row<'_>) -> Result<T>;

    /// The same for a list of ids, [`IN_CHUNK`] at a time. `sql` is given the
    /// `?,?,…` of its `IN (…)`.
    fn query_in<T, C, F>(
        &self,
        ids: &[impl ToSql],
        sql: impl Fn(&str) -> String,
        map: F,
    ) -> Result<C>
    where
        C: FromIterator<T>,
        F: FnMut(&Row<'_>) -> Result<T>;

    /// Runs `sql` for `ids`, [`IN_CHUNK`] ids at a time, binding `lead` before
    /// them; how many rows it changed.
    fn execute_in(
        &self,
        lead: &[&dyn ToSql],
        ids: &[impl ToSql],
        sql: impl Fn(&str) -> String,
    ) -> Result<usize>;
}

impl Statements for Connection {
    fn value<T: FromSql>(&self, sql: &str, params: impl Params) -> Result<T> {
        self.query_row(sql, params, |row| row.get(0))
    }

    fn query_map<T, C, P, F>(&self, sql: &str, params: P, map: F) -> Result<C>
    where
        C: FromIterator<T>,
        P: Params,
        F: FnMut(&Row<'_>) -> Result<T>,
    {
        self.prepare(sql)?.query_map(params, map)?.collect()
    }

    fn query_in<T, C, F>(
        &self,
        ids: &[impl ToSql],
        sql: impl Fn(&str) -> String,
        mut map: F,
    ) -> Result<C>
    where
        C: FromIterator<T>,
        F: FnMut(&Row<'_>) -> Result<T>,
    {
        let mut rows = Vec::with_capacity(ids.len());
        for chunk in ids.chunks(IN_CHUNK) {
            let sql = sql(&placeholders(chunk.len()));
            let found: Vec<T> = self.query_map(&sql, params_from_iter(chunk), &mut map)?;
            rows.extend(found);
        }
        Ok(rows.into_iter().collect())
    }

    fn execute_in(
        &self,
        lead: &[&dyn ToSql],
        ids: &[impl ToSql],
        sql: impl Fn(&str) -> String,
    ) -> Result<usize> {
        let mut changed = 0;
        for chunk in ids.chunks(IN_CHUNK) {
            let bound = lead
                .iter()
                .copied()
                .chain(chunk.iter().map(|id| id as &dyn ToSql));
            changed += self.execute(&sql(&placeholders(chunk.len())), params_from_iter(bound))?;
        }
        Ok(changed)
    }
}

#[cfg(test)]
mod tests {
    use rusqlite::params;

    use super::*;

    const PAST_ONE_CHUNK: usize = IN_CHUNK + 1;

    fn seats(taken: usize) -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE seats (id INTEGER PRIMARY KEY, holder TEXT)")
            .unwrap();
        for id in 0..taken {
            conn.execute("INSERT INTO seats (id) VALUES (?1)", params![id as i64])
                .unwrap();
        }
        conn
    }

    fn numbered(count: usize) -> Vec<i64> {
        (0..count as i64).collect()
    }

    fn held_by(conn: &Connection, holder: &str) -> usize {
        conn.value::<i64>(
            "SELECT COUNT(*) FROM seats WHERE holder = ?1",
            params![holder],
        )
        .unwrap() as usize
    }

    #[test]
    fn a_list_longer_than_one_statement_binds_is_read_whole() {
        let conn = seats(PAST_ONE_CHUNK + 5);

        let found: Vec<i64> = conn
            .query_in(
                &numbered(PAST_ONE_CHUNK),
                |ph| format!("SELECT id FROM seats WHERE id IN ({ph}) ORDER BY id"),
                |r| r.get(0),
            )
            .unwrap();

        assert_eq!(found, numbered(PAST_ONE_CHUNK));
    }

    #[test]
    fn a_list_longer_than_one_statement_binds_is_written_whole() {
        let conn = seats(PAST_ONE_CHUNK + 5);

        let changed = conn
            .execute_in(&[&"ana"], &numbered(PAST_ONE_CHUNK), |ph| {
                format!("UPDATE seats SET holder = ? WHERE id IN ({ph})")
            })
            .unwrap();

        assert_eq!(changed, PAST_ONE_CHUNK);
        assert_eq!(held_by(&conn, "ana"), PAST_ONE_CHUNK);
    }

    #[test]
    fn an_empty_list_runs_no_statement() {
        let conn = Connection::open_in_memory().unwrap();
        let none: [i64; 0] = [];

        let read: Vec<i64> = conn
            .query_in(&none, |_| "not sql".to_string(), |r| r.get(0))
            .unwrap();
        let written = conn.execute_in(&[], &none, |_| "not sql".to_string());

        assert!(read.is_empty());
        assert_eq!(written, Ok(0));
    }

    #[test]
    fn a_row_that_cannot_be_read_fails_the_whole_read() {
        let conn = seats(2);

        let read = conn.query_in::<String, Vec<_>, _>(
            &numbered(2),
            |ph| format!("SELECT id FROM seats WHERE id IN ({ph})"),
            |r| r.get(0),
        );

        assert!(read.is_err());
    }
}
