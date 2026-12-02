use anyhow::Result;
use kroma_domain::playback::Reaction;
use rusqlite::{Params, params};

use crate::Pool;

const REACT: &str = "INSERT INTO reactions (user_id, title_id, score, at) \
    VALUES (?1, ?2, ?3, CAST(strftime('%s', 'now') AS INTEGER)) \
    ON CONFLICT (user_id, title_id) DO UPDATE SET score = excluded.score, at = excluded.at";

const FORGET: &str = "DELETE FROM reactions WHERE user_id = ?1 AND title_id = ?2";

const FORGET_NOT_FOR_ME: &str =
    "DELETE FROM reactions WHERE user_id = ?1 AND title_id = ?2 AND score = -1";

/// Notes what `user_id` said of the movie or show `title_id`, in place of
/// anything they said of it before. Saying it again moves the moment it was said.
pub fn react(pool: &Pool, user_id: &str, (title_id, reaction): (&str, Reaction)) -> Result<()> {
    write(pool, REACT, params![user_id, title_id, reaction.score()])
}

/// Forgets what `user_id` said of `title_id`. Idempotent.
pub fn unreact(pool: &Pool, user_id: &str, title_id: &str) -> Result<()> {
    write(pool, FORGET, [user_id, title_id])
}

/// Notes that `user_id` is not interested in `title_id`: the same as reacting
/// [`Reaction::NotForMe`].
pub fn mark_not_interested(pool: &Pool, user_id: &str, title_id: &str) -> Result<()> {
    react(pool, user_id, (title_id, Reaction::NotForMe))
}

/// Takes back that `user_id` is not interested in `title_id`, leaving a like
/// or a love alone. Idempotent.
pub fn unmark_not_interested(pool: &Pool, user_id: &str, title_id: &str) -> Result<()> {
    write(pool, FORGET_NOT_FOR_ME, [user_id, title_id])
}

fn write(pool: &Pool, sql: &str, values: impl Params) -> Result<()> {
    pool.get()?.execute(sql, values).map(|_| ()).map_err(Into::into)
}

/// Every reaction of `user_id`, with the Unix second each was said at, the
/// latest first.
pub fn reactions(pool: &Pool, user_id: &str) -> Result<Vec<(String, Reaction, i64)>> {
    let conn = pool.get()?;
    let mut read = conn.prepare_cached(
        "SELECT title_id, score, at FROM reactions WHERE user_id = ?1 ORDER BY at DESC, title_id",
    )?;
    let rows = read
        .query_map(params![user_id], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?, r.get(2)?))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(rows
        .into_iter()
        .filter_map(|(id, score, at)| Some((id, Reaction::from_score(score)?, at)))
        .collect())
}

/// The movies and shows `user_id` is not interested in, with the Unix second
/// each was said at, the latest first.
pub fn not_interested(pool: &Pool, user_id: &str) -> Result<Vec<(String, i64)>> {
    Ok(reactions(pool, user_id)?
        .into_iter()
        .filter(|(_, reaction, _)| *reaction == Reaction::NotForMe)
        .map(|(id, _, at)| (id, at))
        .collect())
}

#[cfg(test)]
mod tests;
