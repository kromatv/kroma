use anyhow::Result;
use rusqlite::params;

use crate::Pool;

const KEPT_DAYS: i64 = 120;

/// A title For You put at the head of a viewer's row on one day.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ForYouShown {
    pub user_id: String,
    pub title_id: String,
    /// Days since the Unix epoch, in UTC.
    pub day: i64,
}

/// The first titles of one viewer's For You row on one day.
#[derive(Debug, Clone, Copy)]
pub struct ForYouHead<'a> {
    pub user_id: &'a str,
    /// Days since the Unix epoch, in UTC.
    pub day: i64,
    pub title_ids: &'a [String],
}

/// Notes that a viewer was shown `head`, once a title a day, and forgets what
/// they were shown 120 days before it.
pub fn note_for_you_shown(pool: &Pool, head: ForYouHead) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction()?;
    {
        let mut note = tx.prepare_cached(
            "INSERT OR IGNORE INTO for_you_shown (user_id, title_id, day) VALUES (?1, ?2, ?3)",
        )?;
        for title_id in head.title_ids {
            note.execute(params![head.user_id, title_id, head.day])?;
        }
    }
    tx.execute(
        "DELETE FROM for_you_shown WHERE user_id = ?1 AND day < ?2",
        params![head.user_id, head.day - KEPT_DAYS],
    )?;
    tx.commit()?;
    Ok(())
}

/// Every title For You showed on `since` or a later day, the earliest first.
pub fn for_you_shown_since(pool: &Pool, since: i64) -> Result<Vec<ForYouShown>> {
    let conn = pool.get()?;
    let mut read = conn.prepare(
        "SELECT user_id, title_id, day FROM for_you_shown WHERE day >= ?1 \
         ORDER BY day, user_id, title_id",
    )?;
    let shown = read
        .query_map(params![since], |r| {
            Ok(ForYouShown {
                user_id: r.get(0)?,
                title_id: r.get(1)?,
                day: r.get(2)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(shown)
}

#[cfg(test)]
mod tests;
