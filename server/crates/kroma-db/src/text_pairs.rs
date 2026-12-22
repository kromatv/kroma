use anyhow::Result;

use crate::Pool;

pub(crate) fn text_pairs<C: FromIterator<(String, String)>>(pool: &Pool, sql: &str) -> Result<C> {
    pool.query_map(sql, [], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
    })
}
