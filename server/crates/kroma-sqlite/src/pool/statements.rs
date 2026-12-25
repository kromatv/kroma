use anyhow::Result;
use rusqlite::types::FromSql;
use rusqlite::{Connection, Params, Row};

use super::PoolInner;

impl PoolInner {
    fn lend<T>(&self, run: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Result<T> {
        let kept = self.checkout()?;
        let out = run(&kept.conn);
        self.give_back(kept);
        Ok(out?)
    }

    /// Runs one statement on a pooled connection; how many rows it changed.
    pub fn execute(&self, sql: &str, params: impl Params) -> Result<usize> {
        self.lend(|conn| conn.execute(sql, params))
    }

    /// Runs one statement on a pooled connection, for its effect alone.
    pub fn write(&self, sql: &str, params: impl Params) -> Result<()> {
        self.lend(|conn| conn.execute(sql, params).map(drop))
    }

    /// The first row `sql` returns, through `f`; an error when it returns none.
    pub fn query_row<T, P, F>(&self, sql: &str, params: P, f: F) -> Result<T>
    where
        P: Params,
        F: FnOnce(&Row<'_>) -> rusqlite::Result<T>,
    {
        self.lend(|conn| conn.query_row(sql, params, f))
    }

    /// The first row `sql` returns, through `f`, or `None` when it returns none.
    pub fn query_optional<T, P, F>(&self, sql: &str, params: P, f: F) -> Result<Option<T>>
    where
        P: Params,
        F: FnMut(&Row<'_>) -> rusqlite::Result<T>,
    {
        self.lend(|conn| conn.prepare(sql)?.query_map(params, f)?.next().transpose())
    }

    /// Every row `sql` returns, through `f`, collected into `C`.
    pub fn query_map<T, C, P, F>(&self, sql: &str, params: P, f: F) -> Result<C>
    where
        C: FromIterator<T>,
        P: Params,
        F: FnMut(&Row<'_>) -> rusqlite::Result<T>,
    {
        self.lend(|conn| conn.prepare(sql)?.query_map(params, f)?.collect())
    }

    /// The first column of the first row `sql` returns; an error when it returns none.
    pub fn value<T: FromSql>(&self, sql: &str, params: impl Params) -> Result<T> {
        self.query_row(sql, params, |row| row.get(0))
    }

    /// The first column of the first row `sql` returns, or `None` when it returns none.
    pub fn optional_value<T: FromSql>(&self, sql: &str, params: impl Params) -> Result<Option<T>> {
        self.query_optional(sql, params, |row| row.get(0))
    }

    /// The first column of every row `sql` returns, collected into `C`.
    pub fn column<T: FromSql, C: FromIterator<T>>(
        &self,
        sql: &str,
        params: impl Params,
    ) -> Result<C> {
        self.query_map(sql, params, |row| row.get(0))
    }
}

#[cfg(test)]
mod tests {
    use rusqlite::params;

    use crate::testing::{TempPool, temp_pool};

    fn pool_with_names(tag: &str) -> TempPool {
        let pool = temp_pool(tag);
        pool.get()
            .unwrap()
            .execute_batch("CREATE TABLE names (id INTEGER, name TEXT); INSERT INTO names VALUES (1, 'ada'), (2, 'grace');")
            .unwrap();
        pool
    }

    #[test]
    fn execute_answers_how_many_rows_the_statement_changed() {
        let pool = pool_with_names("statements-execute");

        let changed = pool
            .execute("UPDATE names SET name = ?1", params!["x"])
            .unwrap();

        assert_eq!(changed, 2);
    }

    #[test]
    fn write_applies_the_statement() {
        let pool = pool_with_names("statements-write");

        pool.write("DELETE FROM names WHERE id = ?1", params![1])
            .unwrap();

        let left: i64 = pool
            .query_row("SELECT COUNT(*) FROM names", [], |r| r.get(0))
            .unwrap();
        assert_eq!(left, 1);
    }

    #[test]
    fn a_connection_lent_for_one_statement_goes_back_to_the_pool() {
        let pool = pool_with_names("statements-lent");

        pool.execute("DELETE FROM names WHERE id = ?1", params![1])
            .unwrap();

        assert_eq!(pool.idle.lock().unwrap().len(), 1);
    }

    #[test]
    fn query_row_maps_the_row_the_statement_returns() {
        let pool = pool_with_names("statements-row");

        let name: String = pool
            .query_row("SELECT name FROM names WHERE id = ?1", params![2], |r| {
                r.get(0)
            })
            .unwrap();

        assert_eq!(name, "grace");
    }

    #[test]
    fn query_row_is_an_error_when_no_row_matches() {
        let pool = pool_with_names("statements-row-none");

        let found = pool.query_row("SELECT name FROM names WHERE id = ?1", params![9], |r| {
            r.get::<_, String>(0)
        });

        assert!(found.is_err());
    }

    #[test]
    fn query_optional_is_none_when_no_row_matches() {
        let pool = pool_with_names("statements-optional-none");

        let found: Option<String> = pool
            .query_optional("SELECT name FROM names WHERE id = ?1", params![9], |r| {
                r.get(0)
            })
            .unwrap();

        assert_eq!(found, None);
    }

    #[test]
    fn query_optional_takes_the_first_of_several_rows() {
        let pool = pool_with_names("statements-optional-first");

        let found: Option<String> = pool
            .query_optional("SELECT name FROM names ORDER BY id", [], |r| r.get(0))
            .unwrap();

        assert_eq!(found.as_deref(), Some("ada"));
    }

    #[test]
    fn query_map_collects_every_row() {
        let pool = pool_with_names("statements-map");

        let names: Vec<String> = pool
            .query_map("SELECT name FROM names ORDER BY id", [], |r| r.get(0))
            .unwrap();

        assert_eq!(names, ["ada", "grace"]);
    }

    #[test]
    fn a_failing_statement_still_gives_its_connection_back() {
        let pool = pool_with_names("statements-failing");

        let failed = pool.execute("INSERT INTO missing VALUES (1)", []);

        assert!(failed.is_err());
        assert_eq!(pool.idle.lock().unwrap().len(), 1);
    }
}
