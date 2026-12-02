use anyhow::Result;
use rusqlite::params;

use crate::Pool;

const MARK: &str = "INSERT INTO not_interested (user_id, title_id, at) \
    VALUES (?1, ?2, CAST(strftime('%s', 'now') AS INTEGER)) \
    ON CONFLICT (user_id, title_id) DO UPDATE SET at = excluded.at";

const UNMARK: &str = "DELETE FROM not_interested WHERE user_id = ?1 AND title_id = ?2";

/// Notes that `user_id` is not interested in the movie or show `title_id`.
/// Saying it again moves the moment it was said.
pub fn mark_not_interested(pool: &Pool, user_id: &str, title_id: &str) -> Result<()> {
    write(pool, MARK, [user_id, title_id])
}

/// Takes back that `user_id` is not interested in `title_id`. Idempotent.
pub fn unmark_not_interested(pool: &Pool, user_id: &str, title_id: &str) -> Result<()> {
    write(pool, UNMARK, [user_id, title_id])
}

fn write(pool: &Pool, sql: &str, ids: [&str; 2]) -> Result<()> {
    pool.get()?.execute(sql, ids).map(|_| ()).map_err(Into::into)
}

/// The movies and shows `user_id` is not interested in, with the Unix second
/// each was said at, the latest first.
pub fn not_interested(pool: &Pool, user_id: &str) -> Result<Vec<(String, i64)>> {
    let conn = pool.get()?;
    let mut read = conn.prepare_cached(
        "SELECT title_id, at FROM not_interested WHERE user_id = ?1 ORDER BY at DESC, title_id",
    )?;
    let titles = read
        .query_map(params![user_id], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(titles)
}

#[cfg(test)]
mod tests;
