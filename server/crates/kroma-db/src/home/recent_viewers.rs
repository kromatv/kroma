use anyhow::Result;

use crate::Pool;

const MOST: i64 = 50;

/// The viewers whose homes are worth building before anyone asks, the latest
/// first, each with the language they chose: the one seen last, and every
/// other seen at `since` (RFC3339) or later. Empty while nobody has been seen.
pub fn recent_viewers(pool: &Pool, since: &str) -> Result<Vec<(String, Option<String>)>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT id, language FROM users WHERE last_seen IS NOT NULL \
         AND (last_seen >= ?1 OR id = (SELECT id FROM users WHERE last_seen IS NOT NULL \
         ORDER BY last_seen DESC LIMIT 1)) \
         ORDER BY last_seen DESC LIMIT ?2",
    )?;
    let viewers = stmt
        .query_map(rusqlite::params![since, MOST], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(viewers)
}

#[cfg(test)]
mod tests {
    use kroma_domain::Permission;

    use super::*;
    use crate::testing::temp_pool;

    fn user(pool: &Pool, name: &str) -> String {
        let email = format!("{name}@example.com");
        crate::create_user(pool, &email, name, "hash", &[Permission::Playback])
            .unwrap()
            .id
    }

    fn seen_at(pool: &Pool, id: &str, at: &str) {
        pool.get()
            .unwrap()
            .execute(
                "UPDATE users SET last_seen = ?2, language = 'de' WHERE id = ?1",
                rusqlite::params![id, at],
            )
            .unwrap();
    }

    fn ids(viewers: Vec<(String, Option<String>)>) -> Vec<String> {
        viewers.into_iter().map(|(id, _)| id).collect()
    }

    #[test]
    fn nobody_seen_yet_is_no_viewer() {
        let pool = temp_pool("recent-viewers");
        user(&pool, "never");

        assert!(recent_viewers(&pool, "2026-11-01T00:00:00Z").unwrap().is_empty());
    }

    #[test]
    fn the_viewer_seen_last_comes_with_their_language_however_long_ago() {
        let pool = temp_pool("recent-viewers");
        let earlier = user(&pool, "earlier");
        let later = user(&pool, "later");
        seen_at(&pool, &earlier, "2026-11-26T09:00:00Z");
        seen_at(&pool, &later, "2026-11-26T18:00:00Z");

        let viewers = recent_viewers(&pool, "2026-12-01T00:00:00Z").unwrap();

        assert_eq!(viewers, [(later, Some("de".to_string()))]);
    }

    #[test]
    fn every_viewer_seen_since_comes_the_latest_first() {
        let pool = temp_pool("recent-viewers");
        let gone = user(&pool, "gone");
        let morning = user(&pool, "morning");
        let evening = user(&pool, "evening");
        user(&pool, "never");
        seen_at(&pool, &gone, "2026-11-20T09:00:00Z");
        seen_at(&pool, &morning, "2026-11-26T09:00:00Z");
        seen_at(&pool, &evening, "2026-11-26T18:00:00Z");

        let viewers = recent_viewers(&pool, "2026-11-25T00:00:00Z").unwrap();

        assert_eq!(ids(viewers), [evening, morning]);
    }
}
