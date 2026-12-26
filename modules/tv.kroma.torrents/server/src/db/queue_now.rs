use anyhow::Result;
use rusqlite::params;

use super::Pool;
use crate::downloads::QueueNow;

pub fn keep_queue_now(pool: &Pool, now: &QueueNow) -> Result<()> {
    pool.write(
        "INSERT INTO queue_now (only, body) VALUES (1, ?1) \
         ON CONFLICT(only) DO UPDATE SET body = excluded.body",
        params![serde_json::to_string(now)?],
    )
}

/// What was last kept, or nothing at all when this build cannot read it.
pub fn queue_now(pool: &Pool) -> Result<QueueNow> {
    let body: Option<String> =
        pool.query_row("SELECT (SELECT body FROM queue_now)", [], |row| row.get(0))?;
    Ok(body
        .and_then(|body| serde_json::from_str(&body).ok())
        .unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_support::test_db;

    #[test]
    fn nothing_kept_yet_reads_as_an_idle_queue() {
        let pool = test_db();

        assert_eq!(queue_now(&pool).unwrap(), QueueNow::default());
    }

    #[test]
    fn what_was_kept_last_is_what_is_read() {
        let pool = test_db();
        let starting = QueueNow {
            starting_since: Some(1),
            ..QueueNow::default()
        };
        let ready = QueueNow {
            engine_ready: true,
            ..QueueNow::default()
        };

        keep_queue_now(&pool, &starting).unwrap();
        keep_queue_now(&pool, &ready).unwrap();

        assert_eq!(queue_now(&pool).unwrap(), ready);
    }

    #[test]
    fn what_another_build_kept_reads_as_an_idle_queue() {
        let pool = test_db();
        pool.write("INSERT INTO queue_now (only, body) VALUES (1, '[]')", [])
            .unwrap();

        assert_eq!(queue_now(&pool).unwrap(), QueueNow::default());
    }
}
