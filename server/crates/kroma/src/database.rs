mod row;

use std::ops::Deref;

use kroma_module_sdk::db::{Pool, PooledConn};
use rusqlite::{params_from_iter, Params};
use serde::de::DeserializeOwned;

use crate::{Error, Result};

const IN_ONE_LIST: usize = 500;

/// One of a module's two databases, with the statements a route runs most
/// often. Each runs off the async runtime and fails as a logged `500`. It
/// derefs to its [`Pool`] for anything else.
///
/// A row is read into a `T` by column: a struct takes each column into the
/// field of that name, matched without case or underscores, so `created_at`
/// fills a field serialized as `createdAt`. A tuple or a single value takes
/// the columns in order, and an `INTEGER` column fills a `bool`.
#[derive(Clone)]
pub struct Database(Pool);

impl Database {
    pub(crate) fn new(pool: Pool) -> Self {
        Self(pool)
    }

    /// Every row `sql` selects.
    pub async fn all<T>(&self, sql: &str, params: impl Params + Send + 'static) -> Result<Vec<T>>
    where
        T: DeserializeOwned + Send + 'static,
    {
        let sql = sql.to_owned();
        self.run(move |conn| Ok(row::read(conn, &sql, params)?))
            .await
    }

    /// Every row `sql` selects among `listed`, whose place in it is
    /// `IN ({listed})`: a list of any length, which goes a few hundred values at
    /// a time. A grant on the core database refuses `json_each`, the other way
    /// to pass a list to one statement.
    pub async fn all_among<T>(&self, sql: &str, listed: &[String]) -> Result<Vec<T>>
    where
        T: DeserializeOwned + Send + 'static,
    {
        let sql = sql.to_owned();
        let listed = listed.to_vec();
        self.run(move |conn| {
            let mut rows = Vec::new();
            for some in listed.chunks(IN_ONE_LIST) {
                let sql = sql.replace("{listed}", &vec!["?"; some.len()].join(","));
                rows.extend(row::read(conn, &sql, params_from_iter(some))?);
            }
            Ok(rows)
        })
        .await
    }

    /// The first row `sql` selects, if any.
    pub async fn optional<T>(
        &self,
        sql: &str,
        params: impl Params + Send + 'static,
    ) -> Result<Option<T>>
    where
        T: DeserializeOwned + Send + 'static,
    {
        Ok(self.all(sql, params).await?.into_iter().next())
    }

    /// The first row `sql` selects, and a `404` with `not found` when there is
    /// none.
    pub async fn one<T>(&self, sql: &str, params: impl Params + Send + 'static) -> Result<T>
    where
        T: DeserializeOwned + Send + 'static,
    {
        self.optional(sql, params)
            .await?
            .ok_or_else(|| Error::not_found("not found"))
    }

    /// Runs one statement and answers how many rows it changed.
    pub async fn execute(&self, sql: &str, params: impl Params + Send + 'static) -> Result<usize> {
        let sql = sql.to_owned();
        self.run(move |conn| Ok(conn.execute(&sql, params)?)).await
    }

    /// Runs `work` on a connection of its own, for a transaction or whatever
    /// the statements above do not cover.
    pub async fn run<T, F>(&self, work: F) -> Result<T>
    where
        F: FnOnce(&mut PooledConn) -> Result<T> + Send + 'static,
        T: Send + 'static,
    {
        let pool = self.0.clone();
        crate::blocking(move || work(&mut pool.get()?)).await
    }
}

impl Deref for Database {
    type Target = Pool;

    fn deref(&self) -> &Pool {
        &self.0
    }
}

#[cfg(test)]
mod tests;
