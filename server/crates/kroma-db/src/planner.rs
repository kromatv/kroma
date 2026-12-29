//! What SQLite's planner is told of the tables it has not counted. Knowing
//! nothing of one, it reads whole titles where a narrow index holds the answer.

use anyhow::Result;
use rusqlite::Connection;

/// Gives every large table that `ANALYZE` has not counted the counts of a
/// library of 5,000 titles, so a database plans its reads from its first start
/// as it will once it is filled and counted. A real count is never replaced.
pub(crate) fn assume_a_library(conn: &Connection) -> Result<()> {
    conn.execute_batch("ANALYZE sqlite_schema")?;
    conn.execute(
        "INSERT INTO sqlite_stat1 (tbl, idx, stat) \
         SELECT made.tbl_name, made.name, typical.value FROM json_each(?1) AS typical \
         JOIN sqlite_schema AS made ON made.type = 'index' AND made.name = typical.key \
         WHERE made.tbl_name NOT IN (SELECT tbl FROM sqlite_stat1)",
        [include_str!("planner/typical.json")],
    )?;
    conn.execute_batch("ANALYZE sqlite_schema")?;
    Ok(())
}

#[cfg(test)]
mod tests;
