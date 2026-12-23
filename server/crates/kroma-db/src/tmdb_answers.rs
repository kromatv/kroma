//! The TMDB answers a title or person page asks for (`tmdb_answers`), kept
//! between asks and across restarts, each under the key its reader builds and as
//! the JSON that reader wrote.

use super::{params, Pool, Result};

#[cfg(test)]
mod tests;

/// One kept answer: its key, when it was read from TMDB, and what was read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TmdbAnswer {
    pub key: String,
    pub read_at_ms: i64,
    pub body: String,
}

/// The answer kept under `key`, if there is one.
pub fn tmdb_answer(pool: &Pool, key: &str) -> Result<Option<TmdbAnswer>> {
    pool.query_optional(
        "SELECT read_at, body FROM tmdb_answers WHERE key = ?1",
        params![key],
        |row| {
            Ok(TmdbAnswer {
                key: key.to_owned(),
                read_at_ms: row.get(0)?,
                body: row.get(1)?,
            })
        },
    )
}

/// Keep `answer` in place of the one kept under its key, and drop every
/// answer read before `before_ms`.
pub fn keep_tmdb_answer(pool: &Pool, answer: &TmdbAnswer, before_ms: i64) -> Result<()> {
    pool.write(
        "INSERT INTO tmdb_answers (key, read_at, body) VALUES (?1, ?2, ?3) \
         ON CONFLICT(key) DO UPDATE SET read_at = excluded.read_at, body = excluded.body",
        params![answer.key, answer.read_at_ms, answer.body],
    )?;
    pool.write(
        "DELETE FROM tmdb_answers WHERE read_at < ?1",
        params![before_ms],
    )
}
