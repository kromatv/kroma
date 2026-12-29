//! What SQLite's planner is told of the tables it has not counted. Knowing
//! nothing of one, it reads whole titles where a narrow index holds the answer.

use anyhow::Result;
use rusqlite::Connection;

/// Gives every large table that `ANALYZE` has not counted the counts of a
/// library of 5,000 titles, so a database plans its reads from its first start
/// as it will once it is filled and counted. A real count is never replaced.
pub(crate) fn assume_a_library(conn: &Connection) -> Result<()> {
    conn.execute_batch(include_str!("planner/typical.sql"))?;
    Ok(())
}

#[cfg(test)]
mod tests;
