//! How far through a show a user is, as a percent.

use std::collections::HashMap;

use anyhow::Result;
use kroma_domain::WatchThresholds;
use rusqlite::{params, Connection, OptionalExtension, Params};

use crate::{Pool, Statements};

const EPISODES_PER_SHOW: &str = "SELECT show_id, COUNT(*) FROM items \
     WHERE kind = 'episode' AND show_id IS NOT NULL GROUP BY show_id";

const WATCHED_PER_SHOW: &str = "SELECT i.show_id, COUNT(*) FROM watched w \
     JOIN items i ON i.id = w.item_id \
     WHERE w.user_id = ?1 AND i.kind = 'episode' AND i.show_id IS NOT NULL GROUP BY i.show_id";

const EPISODES_OF_SHOW: &str = "SELECT COUNT(*) FROM items WHERE kind = 'episode' AND show_id = ?1";

const WATCHED_OF_SHOW: &str = "SELECT COUNT(*) FROM watched w JOIN items i ON i.id = w.item_id \
     WHERE w.user_id = ?1 AND i.kind = 'episode' AND i.show_id = ?2";

fn episodes_by_show(
    conn: &Connection,
    sql: &str,
    params: impl Params,
) -> rusqlite::Result<HashMap<String, i64>> {
    conn.query_map(sql, params, |r| Ok((r.get(0)?, r.get(1)?)))
}

// Watched and in-progress are disjoint: mark_watched deletes the progress row.
fn latest_fraction_by_show(
    conn: &Connection,
    user_id: &str,
    thresholds: WatchThresholds,
) -> rusqlite::Result<HashMap<String, f64>> {
    conn.query_map(
        &format!(
            "SELECT i.show_id, p.position_ms, p.duration_ms FROM progress p JOIN items i ON i.id = p.item_id \
             WHERE p.user_id = ?1 AND i.kind = 'episode' AND i.show_id IS NOT NULL AND {} \
             ORDER BY p.updated_at",
            super::resumable_sql(thresholds)
        ),
        [user_id],
        |r| Ok((r.get(0)?, fraction(r.get(1)?, r.get(2)?))),
    )
}

/// Per-user progress through each show, as a percent 0–100 (only shows with >0).
/// `(watched episodes + the in-progress episode's fraction) / total episodes`
/// a Plex-style series completion bar for show cards.
pub fn show_progress(
    pool: &Pool,
    user_id: &str,
    thresholds: WatchThresholds,
) -> Result<HashMap<String, u8>> {
    let conn = pool.get()?;
    let watched = episodes_by_show(&conn, WATCHED_PER_SHOW, [user_id])?;
    let latest = latest_fraction_by_show(&conn, user_id, thresholds)?;
    let seen = |show: &String| {
        watched.get(show).map_or(0.0, |count| *count as f64) + latest.get(show).unwrap_or(&0.0)
    };

    let totals = episodes_by_show(&conn, EPISODES_PER_SHOW, [])?;
    let shares = totals
        .into_iter()
        .filter_map(|(show, total)| percent(seen(&show), total).map(|share| (show, share)));
    Ok(shares.collect())
}

/// Series-completion percent (0–100) for a single show, or `None` if no progress
/// (lighter than [`show_progress`] for a one-show detail page).
pub fn show_progress_one(
    pool: &Pool,
    (user_id, show_id): (&str, &str),
    thresholds: WatchThresholds,
) -> Result<Option<u8>> {
    let conn = pool.get()?;
    let total: i64 = conn.query_row(EPISODES_OF_SHOW, params![show_id], |r| r.get(0))?;
    let watched: i64 = conn.query_row(WATCHED_OF_SHOW, params![user_id, show_id], |r| r.get(0))?;
    let resumed = conn
        .query_row(
            &format!(
                "SELECT p.position_ms, p.duration_ms FROM progress p JOIN items i ON i.id = p.item_id \
                 WHERE p.user_id = ?1 AND i.show_id = ?2 AND i.kind = 'episode' AND {} \
                 ORDER BY p.updated_at DESC LIMIT 1",
                super::resumable_sql(thresholds)
            ),
            params![user_id, show_id],
            |r| Ok(fraction(r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    Ok(percent(watched as f64 + resumed.unwrap_or(0.0), total))
}

fn fraction(position_ms: i64, duration_ms: Option<i64>) -> f64 {
    match duration_ms {
        Some(length) if length > 0 => (position_ms as f64 / length as f64).clamp(0.0, 1.0),
        _ => 0.0,
    }
}

fn percent(episodes_seen: f64, total: i64) -> Option<u8> {
    let share = (episodes_seen / total as f64 * 100.0)
        .round()
        .clamp(0.0, 100.0) as u8;
    (share > 0).then_some(share)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::playback::test_support::*;
    use crate::playback::{
        PositionSave, continue_watching, mark_watched, upsert_progress, write_saves,
    };

    #[test]
    fn show_progress_and_one_compute_percent() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "e", 4); // e1..e4
        seed_show(&pool, "s2", "f", 2); // f1..f2 (untouched)
        seed_show(&pool, "s3", "g", 2); // g1..g2 (fully watched)

        // s1: two watched + one in-progress at 0.4 -> (2 + 0.4)/4 = 60%.
        mark_watched(&pool, &uid, "e1").unwrap();
        mark_watched(&pool, &uid, "e2").unwrap();
        upsert_progress(&pool, &uid, "e3", 24_000, Some(60_000)).unwrap();

        // s3: both episodes watched -> 100%.
        mark_watched(&pool, &uid, "g1").unwrap();
        mark_watched(&pool, &uid, "g2").unwrap();

        let map = show_progress(&pool, &uid, WatchThresholds::default()).unwrap();
        assert_eq!(map.get("s1"), Some(&60));
        assert_eq!(map.get("s3"), Some(&100));
        // s2 has no progress -> excluded (0% rows are dropped).
        assert_eq!(map.get("s2"), None);
        // Movies are never series-progress rows.
        assert_eq!(map.get("m1"), None);

        // Single-show variant agrees, and is None for no-progress / unknown shows.
        assert_eq!(
            show_progress_one(&pool, (&uid, "s1"), WatchThresholds::default()).unwrap(),
            Some(60)
        );
        assert_eq!(
            show_progress_one(&pool, (&uid, "s3"), WatchThresholds::default()).unwrap(),
            Some(100)
        );
        assert_eq!(
            show_progress_one(&pool, (&uid, "s2"), WatchThresholds::default()).unwrap(),
            None
        );
        assert_eq!(
            show_progress_one(&pool, (&uid, "no-such-show"), WatchThresholds::default()).unwrap(),
            None
        );
    }

    #[test]
    fn an_episode_of_an_unenriched_show_keeps_its_own_metadata() {
        let (pool, uid) = pool_with_user();
        {
            let conn = pool.get().unwrap();
            pool.sql(
                "INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t')",
            );
            conn.execute(
                "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,metadata,added_at) \
                 VALUES ('e1','episode','Ep','mkv','lib','s1',1,1,?1,'t')",
                params![r#"{"tmdbId":11,"genres":[],"tmdbUrl":"http://tmdb/ep","backdropUrl":"episode-still.jpg"}"#],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) \
                 VALUES (?1,'e1',20000,100000,'2021-01-01T00:00:00Z')",
                params![uid],
            )
            .unwrap();
        }

        let cw = continue_watching(&pool, &uid, WatchThresholds::default()).unwrap();
        let meta = cw[0]
            .item
            .metadata
            .as_ref()
            .expect("the episode's own metadata is kept");
        assert_eq!(meta.backdrop_url.as_deref(), Some("episode-still.jpg"));
        assert!(
            meta.poster_url.is_none(),
            "there is no show artwork to borrow"
        );
    }

    #[test]
    fn an_episode_said_to_last_no_time_counts_as_no_fraction() {
        assert_eq!(fraction(5, Some(0)), 0.0);
        assert_eq!(fraction(1, Some(1)), 1.0);
    }

    #[test]
    fn the_smallest_step_that_rounds_to_one_percent_is_shown() {
        assert_eq!(percent(1.0, 100), Some(1));
        assert_eq!(percent(0.4, 100), None);
    }

    #[test]
    fn of_two_started_episodes_only_the_latest_counts() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "e", 2);
        for (episode, position, at) in [
            ("e1", 20_000, "2021-01-02T00:00:00Z"),
            ("e2", 80_000, "2021-01-01T00:00:00Z"),
        ] {
            pool.execute(
                "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) \
                 VALUES (?1,?2,?3,100000,?4)",
                params![uid, episode, position, at],
            )
            .unwrap();
        }

        let one = show_progress_one(&pool, (&uid, "s1"), WatchThresholds::default()).unwrap();
        let all = show_progress(&pool, &uid, WatchThresholds::default()).unwrap();

        assert_eq!(one, Some(10));
        assert_eq!(all.get("s1"), Some(&10));
    }

    #[test]
    fn an_in_progress_episode_of_unknown_length_counts_as_no_fraction() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "e", 4);
        mark_watched(&pool, &uid, "e1").unwrap();
        upsert_progress(&pool, &uid, "e2", 30_000, None).unwrap();

        assert_eq!(
            show_progress(&pool, &uid, WatchThresholds::default())
                .unwrap()
                .get("s1"),
            Some(&25)
        );
        assert_eq!(
            show_progress_one(&pool, (&uid, "s1"), WatchThresholds::default()).unwrap(),
            Some(25)
        );
    }

    #[test]
    fn a_single_shows_progress_errors_rather_than_reading_as_untouched() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "e", 3);
        pool.sql("DROP TABLE watched");
        assert!(show_progress_one(&pool, (&uid, "s1"), WatchThresholds::default()).is_err());

        pool.sql("DROP TABLE items");
        assert!(show_progress_one(&pool, (&uid, "s1"), WatchThresholds::default()).is_err());
    }

    #[test]
    fn an_episode_finished_short_of_its_end_counts_once() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "e", 4);

        let finished = PositionSave {
            duration_ms: Some(1_000_000),
            finished: true,
            ..saved(&uid, "e1", 920_000)
        };
        write_saves(&pool, &[finished]).unwrap();
        let one = show_progress_one(&pool, (&uid, "s1"), WatchThresholds::default()).unwrap();
        let all = show_progress(&pool, &uid, WatchThresholds::default()).unwrap();

        assert_eq!(one, Some(25));
        assert_eq!(all.get("s1"), Some(&25));
    }
}
