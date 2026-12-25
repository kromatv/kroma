//! Who waits for a title's smaller download, while the server has yet to make
//! its picture.

use kroma_primitives::now_ms;
use rusqlite::types::FromSql;
use rusqlite::Params;

use crate::{params, Pool, Result};

/// `user_id` waits for `item_id`: whether they did not already. Asked again,
/// they keep their place.
pub fn ask(pool: &Pool, item_id: &str, user_id: &str) -> Result<bool> {
    changed(
        pool,
        "INSERT OR IGNORE INTO small_downloads (item_id, user_id, at) VALUES (?1, ?2, ?3)",
        params![item_id, user_id, now_ms()],
    )
}

/// `user_id` no longer waits for `item_id`: whether they did.
pub fn give_up(pool: &Pool, item_id: &str, user_id: &str) -> Result<bool> {
    let sql = "DELETE FROM small_downloads WHERE item_id = ?1 AND user_id = ?2";
    changed(pool, sql, [item_id, user_id])
}

fn changed(pool: &Pool, sql: &str, values: impl Params) -> Result<bool> {
    Ok(pool.get()?.execute(sql, values)? == 1)
}

/// The title that has been waited for the longest.
pub fn next(pool: &Pool) -> Result<Option<String>> {
    let first = "SELECT item_id FROM small_downloads ORDER BY at, item_id LIMIT 1";
    read(pool, &format!("SELECT ({first})"), [])
}

/// Whether anybody still waits for `item_id`.
pub fn is_wanted(pool: &Pool, item_id: &str) -> Result<bool> {
    let anybody = "SELECT EXISTS (SELECT 1 FROM small_downloads WHERE item_id = ?1)";
    read(pool, anybody, [item_id])
}

fn read<T: FromSql>(pool: &Pool, sql: &str, values: impl Params) -> Result<T> {
    Ok(pool.get()?.query_row(sql, values, |row| row.get(0))?)
}

/// Ends the wait for `item_id`: the accounts that waited, the first to ask first.
pub fn settle(pool: &Pool, item_id: &str) -> Result<Vec<String>> {
    let mut conn = pool.get()?;
    let tx = conn.transaction()?;
    let waited = tx
        .prepare("SELECT user_id FROM small_downloads WHERE item_id = ?1 ORDER BY at, user_id")?
        .query_map([item_id], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    tx.execute("DELETE FROM small_downloads WHERE item_id = ?1", [item_id])?;
    tx.commit()?;
    Ok(waited)
}

#[cfg(test)]
mod tests;
