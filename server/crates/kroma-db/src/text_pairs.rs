use anyhow::Result;

use crate::Pool;

pub(crate) fn text_pairs<C: FromIterator<(String, String)>>(pool: &Pool, sql: &str) -> Result<C> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}
