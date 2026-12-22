//! What a viewer watched since a stamp of theirs was read.

use anyhow::Result;
use rusqlite::params;

use super::HomeActivity;
use crate::Pool;

const WATCHED_SINCE: &str =
    "SELECT COALESCE(i.show_id, t.item_id), MAX(i.show_id IS NOT NULL), MAX(t.finished) \
    FROM (SELECT item_id, 0 AS finished FROM progress WHERE user_id = ?1 AND updated_at >= ?2 \
          UNION ALL \
          SELECT item_id, 1 FROM watched WHERE user_id = ?1 AND watched_at >= ?3) t \
    LEFT JOIN items i ON i.id = t.item_id GROUP BY 1";

/// A movie or a show a viewer watched some of.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WatchedTitle {
    /// The movie, or the show an episode belongs to.
    pub id: String,
    pub show: bool,
    /// They finished it, or an episode of it.
    pub finished: bool,
}

/// Every title `user_id` played or marked watched since `stamp` was read. The
/// latest one `stamp` counted is among them.
pub fn watched_since(
    pool: &Pool,
    user_id: &str,
    stamp: &HomeActivity,
) -> Result<Vec<WatchedTitle>> {
    let [progress, watched] =
        [&stamp.progress, &stamp.watched].map(|(_, latest)| latest.as_deref().unwrap_or_default());
    pool.query_map(WATCHED_SINCE, params![user_id, progress, watched], |r| {
        Ok(WatchedTitle {
            id: r.get(0)?,
            show: r.get(1)?,
            finished: r.get(2)?,
        })
    })
}

#[cfg(test)]
mod tests {
    use rusqlite::params;

    use super::{watched_since, WatchedTitle};
    use crate::home::test_support::{seeded, seeded_user};
    use crate::{home_activity, Pool};

    fn resumed(pool: &Pool, user: &str, item: &str, at: &str) {
        pool.get()
            .unwrap()
            .execute(
                "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) \
                 VALUES (?1,?2,60000,7200000,?3)",
                params![user, item, at],
            )
            .unwrap();
    }

    fn finished(pool: &Pool, user: &str, item: &str, at: &str) {
        pool.get()
            .unwrap()
            .execute(
                "INSERT INTO watched (user_id,item_id,watched_at) VALUES (?1,?2,?3)",
                params![user, item, at],
            )
            .unwrap();
    }

    fn title(id: &str, show: bool, finished: bool) -> WatchedTitle {
        WatchedTitle {
            id: id.into(),
            show,
            finished,
        }
    }

    const BEFORE: &str = "2026-01-01T00:00:00Z";
    const LATEST: &str = "2026-01-02T00:00:00Z";
    const AFTER: &str = "2026-01-03T00:00:00Z";

    #[test]
    fn a_film_begun_or_finished_since_is_read_and_an_older_one_is_not() {
        let pool = seeded();
        let user = seeded_user(&pool);
        resumed(&pool, &user, "nogen", BEFORE);
        resumed(&pool, &user, "seed", LATEST);
        finished(&pool, &user, "nogen", BEFORE);
        let mut stamp = home_activity(&pool, &user).unwrap();
        stamp.watched.1 = Some(LATEST.into());

        resumed(&pool, &user, "c1", AFTER);
        finished(&pool, &user, "c2", AFTER);

        let since = watched_since(&pool, &user, &stamp).unwrap();
        assert_eq!(
            since,
            [
                title("c1", false, false),
                title("c2", false, true),
                title("seed", false, false)
            ]
        );
    }

    #[test]
    fn everything_is_read_since_a_stamp_that_counted_nothing() {
        let pool = seeded();
        let user = seeded_user(&pool);
        let stamp = home_activity(&pool, &user).unwrap();

        resumed(&pool, &user, "c1", BEFORE);
        finished(&pool, &user, "c1", BEFORE);

        let since = watched_since(&pool, &user, &stamp).unwrap();
        assert_eq!(since, [title("c1", false, true)]);
    }

    #[test]
    fn an_episode_finished_since_answers_as_its_show() {
        let pool = seeded();
        let user = seeded_user(&pool);
        let stamp = home_activity(&pool, &user).unwrap();

        resumed(&pool, &user, "e1", AFTER);
        finished(&pool, &user, "e1", AFTER);

        let since = watched_since(&pool, &user, &stamp).unwrap();
        assert_eq!(since, [title("sh1", true, true)]);
    }

    #[test]
    fn what_someone_else_watched_is_theirs() {
        let pool = seeded();
        let user = seeded_user(&pool);
        let other = crate::create_user(&pool, "o@e.com", "o", "hash", &[])
            .unwrap()
            .id;
        let stamp = home_activity(&pool, &user).unwrap();

        resumed(&pool, &other, "c1", AFTER);
        finished(&pool, &other, "c2", AFTER);

        assert_eq!(watched_since(&pool, &user, &stamp).unwrap(), []);
    }
}
