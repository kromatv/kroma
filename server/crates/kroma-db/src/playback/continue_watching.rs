//! What a user can pick up again, newest first.

use std::collections::HashMap;

use anyhow::Result;
use rusqlite::{params, Connection};

use super::on_deck::on_deck;
use super::show_artwork::borrow_show_artwork;
use crate::hydrate::items_by_ids_ordered;
use crate::{Pool, Statements};
use kroma_domain::{ContinueItem, MediaItem, WatchThresholds};

/// The tables [`left_to_continue`] reads.
pub const LEFT_FROM: &[&str] = &["progress", "watched", "items", "markers"];

/// The tables [`titles_to_continue`] reads, besides the overlay's
/// [`crate::localize::LOCALIZED_FROM`].
pub const TITLES_TO_CONTINUE_FROM: &[&str] =
    &["items", "files", "markers", "audio_analysis", "shows"];

const LIMIT: usize = 30;

/// Where an account left a title it can pick up again, and when.
#[derive(Debug, Clone)]
pub struct LeftOn {
    pub item_id: String,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    pub at: String,
}

impl LeftOn {
    /// The entry of the list, with `item` as the title it is about.
    pub fn with<T>(self, item: T) -> ContinueItem<T> {
        ContinueItem {
            item,
            position_ms: self.position_ms,
            duration_ms: self.duration_ms,
            updated_at: self.at,
        }
    }
}

fn mid_play(
    conn: &Connection,
    user_id: &str,
    thresholds: WatchThresholds,
) -> rusqlite::Result<Vec<LeftOn>> {
    // The JOIN drops any orphan progress row whose item no longer exists.
    conn.query_map(
        &format!(
            "SELECT p.item_id,p.position_ms,p.duration_ms,p.updated_at \
             FROM progress p JOIN items i ON i.id = p.item_id \
             WHERE p.user_id = ?1 AND i.absent_since IS NULL AND {} \
             ORDER BY p.updated_at DESC LIMIT ?2",
            super::resumable_sql(thresholds)
        ),
        params![user_id, LIMIT as i64],
        |r| {
            Ok(LeftOn {
                item_id: r.get(0)?,
                position_ms: r.get(1)?,
                duration_ms: r.get(2)?,
                at: r.get(3)?,
            })
        },
    )
}

// A show whose last episode was finished holds no resume row, so it would fall
// off the list entirely: the episode it is left on joins at position 0, dated by
// when that show was last watched.
fn left_on(conn: &Connection, user_id: &str, thresholds: WatchThresholds) -> Result<Vec<LeftOn>> {
    let mut left = mid_play(conn, user_id, thresholds)?;
    let next = on_deck(conn, user_id, LIMIT, thresholds)?;
    left.extend(next.into_iter().map(|(item_id, at)| LeftOn {
        item_id,
        position_ms: 0,
        duration_ms: None,
        at,
    }));
    Ok(left)
}

/// Where "Continue watching" is read from: resumable items (past the resume
/// threshold, not finished by the watched rule), plus the episode a show is left
/// on when none of it is mid-play (at position 0). Newest first.
pub fn left_to_continue(
    pool: &Pool,
    user_id: &str,
    thresholds: WatchThresholds,
) -> Result<Vec<LeftOn>> {
    let conn = pool.get()?;
    let mut left = left_on(&conn, user_id, thresholds)?;
    left.sort_by(|a, b| b.at.cmp(&a.at));
    left.truncate(LIMIT);
    Ok(left)
}

/// The titles of `ids` as "Continue watching" shows them, an episode with the
/// artwork of its show.
pub fn titles_to_continue(pool: &Pool, ids: &[&str]) -> Result<Vec<MediaItem>> {
    let conn = pool.get()?;
    let mut items = items_by_ids_ordered(&conn, ids)?;
    borrow_show_artwork(&conn, &mut items)?;
    Ok(items)
}

/// "Continue watching": [`left_to_continue`], each carried as a full
/// [`MediaItem`] so clients render normal cards.
pub fn continue_watching(
    pool: &Pool,
    user_id: &str,
    thresholds: WatchThresholds,
) -> Result<Vec<ContinueItem>> {
    let left = left_to_continue(pool, user_id, thresholds)?;
    let ids: Vec<&str> = left.iter().map(|one| one.item_id.as_str()).collect();
    let items = titles_to_continue(pool, &ids)?;
    let mut by_id: HashMap<String, MediaItem> = items
        .into_iter()
        .map(|item| (item.id.clone(), item))
        .collect();
    let on_the_rail = left.into_iter().filter_map(|one| {
        let item = by_id.remove(&one.item_id)?;
        Some(one.with(item))
    });
    Ok(on_the_rail.collect())
}

/// The ids "Continue watching" occupies, plus the parent show of any episode
/// among them: what the home generator must not offer again in a row below it.
pub fn continue_watching_ids(
    pool: &Pool,
    user_id: &str,
    thresholds: WatchThresholds,
) -> Result<Vec<String>> {
    let conn = pool.get()?;
    let left = left_on(&conn, user_id, thresholds)?;
    let mut ids: Vec<String> = left.into_iter().map(|one| one.item_id).collect();
    let refs: Vec<&str> = ids.iter().map(String::as_str).collect();
    ids.extend(crate::show_ids_for(pool, &refs)?);
    Ok(ids)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::playback::test_support::*;
    use crate::playback::{mark_watched, upsert_progress};
    use kroma_domain::MarkerKind;

    const TWO_HOURS: i64 = 7_200_000;

    fn rail(pool: &Pool, uid: &str, thresholds: WatchThresholds) -> Vec<String> {
        continue_watching(pool, uid, thresholds)
            .unwrap()
            .into_iter()
            .map(|c| c.item.id)
            .collect()
    }

    #[test]
    fn continue_watching_filters_and_orders() {
        let (pool, uid) = pool_with_user(); // m1 already an item
        for id in ["low", "done", "nodur"] {
            seed_movie(&pool, id);
        }
        {
            // (item, position, duration, updated_at)
            let rows: [(&str, i64, Option<i64>, &str); 4] = [
                ("nodur", 30_000, None, "2021-01-01T00:00:00Z"),
                ("m1", 20_000, Some(100_000), "2021-01-02T00:00:00Z"),
                ("low", 5_000, Some(100_000), "2021-01-03T00:00:00Z"),
                ("done", 91_000, Some(100_000), "2021-01-04T00:00:00Z"),
            ];
            for (id, pos, dur, at) in rows {
                pool.execute(
                    "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) \
                     VALUES (?1,?2,?3,?4,?5)",
                    params![uid, id, pos, dur, at],
                )
                .unwrap();
            }
        }

        let cw = continue_watching(&pool, &uid, WatchThresholds::default()).unwrap();
        let ids: Vec<&str> = cw.iter().map(|c| c.item.id.as_str()).collect();
        assert_eq!(ids, vec!["m1", "nodur"]);
        assert_eq!(cw[0].position_ms, 20_000);
        assert_eq!(cw[0].duration_ms, Some(100_000));
        assert_eq!(cw[1].position_ms, 30_000);
        assert_eq!(cw[1].duration_ms, None);
    }

    #[test]
    fn the_ids_already_on_the_continue_rail_include_the_parent_show() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "e", 3);
        {
            let conn = pool.get().unwrap();
            conn.execute(
                "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) \
                 VALUES (?1,'e1',20000,100000,'2021-01-01T00:00:00Z')",
                params![uid],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) \
                 VALUES (?1,'m1',5000,100000,'2021-01-02T00:00:00Z')",
                params![uid],
            )
            .unwrap();
        }

        let mut ids = continue_watching_ids(&pool, &uid, WatchThresholds::default()).unwrap();
        ids.sort();

        assert_eq!(ids, vec!["e1".to_string(), "s1".to_string()]);
    }

    #[test]
    fn a_position_inside_the_credits_leaves_the_rail() {
        let (pool, uid) = pool_with_user();
        seed_movie(&pool, "marked");
        crate::set_marker(
            &pool,
            "marked",
            MarkerKind::Credits,
            60_000,
            100_000,
            "video",
        )
        .unwrap();
        for (id, pos) in [("m1", 60_000), ("marked", 60_000)] {
            pool.execute(
                "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) \
                 VALUES (?1,?2,?3,100000,'2021-01-01T00:00:00Z')",
                params![uid, id, pos],
            )
            .unwrap();
        }

        let cw = continue_watching(&pool, &uid, WatchThresholds::default()).unwrap();

        let ids: Vec<&str> = cw.iter().map(|c| c.item.id.as_str()).collect();
        assert_eq!(ids, vec!["m1"]);
    }

    #[test]
    fn continue_watching_episode_borrows_show_artwork() {
        let (pool, uid) = pool_with_user();
        {
            let conn = pool.get().unwrap();
            conn.execute(
                "INSERT INTO shows (id,library,title,metadata,added_at) VALUES ('s1','lib','Show',?1,'t')",
                params![r#"{"tmdbId":10,"genres":[],"tmdbUrl":"http://tmdb/show","posterUrl":"show-poster.jpg","backdropUrl":"show-backdrop.jpg"}"#],
            )
            .unwrap();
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
        assert_eq!(cw.len(), 1);
        let meta = cw[0]
            .item
            .metadata
            .as_ref()
            .expect("episode inherits show metadata");
        assert_eq!(meta.poster_url.as_deref(), Some("show-poster.jpg"));
        assert_eq!(meta.backdrop_url.as_deref(), Some("episode-still.jpg"));
    }

    #[test]
    fn continue_watching_offers_the_next_episode_once_one_is_finished() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "e", 3);

        pool.execute(
            "INSERT INTO watched (user_id,item_id,watched_at) \
             VALUES (?1,'e1','2021-01-05T00:00:00Z')",
            params![uid],
        )
        .unwrap();

        let cw = continue_watching(&pool, &uid, WatchThresholds::default()).unwrap();

        let ids: Vec<&str> = cw.iter().map(|c| c.item.id.as_str()).collect();
        assert_eq!(ids, vec!["e2"]);
        assert_eq!(cw[0].position_ms, 0);
        assert_eq!(cw[0].updated_at, "2021-01-05T00:00:00Z");
    }

    #[test]
    fn continue_watching_skips_a_show_caught_up_or_already_mid_episode() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "a", 2);
        seed_show(&pool, "s2", "b", 2);

        {
            let conn = pool.get().unwrap();
            for id in ["a1", "a2", "b1"] {
                conn.execute(
                    "INSERT INTO watched (user_id,item_id,watched_at) \
                     VALUES (?1,?2,'2021-01-01T00:00:00Z')",
                    params![uid, id],
                )
                .unwrap();
            }
            conn.execute(
                "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) \
                 VALUES (?1,'b2',20000,100000,'2021-01-02T00:00:00Z')",
                params![uid],
            )
            .unwrap();
        }

        let cw = continue_watching(&pool, &uid, WatchThresholds::default()).unwrap();

        let ids: Vec<&str> = cw.iter().map(|c| c.item.id.as_str()).collect();
        assert_eq!(ids, vec!["b2"]);
        assert_eq!(cw[0].position_ms, 20_000);
    }

    #[test]
    fn a_title_left_short_of_the_resume_threshold_stays_off_the_rail() {
        let (pool, uid) = pool_with_user();
        seed_movie(&pool, "m2");

        upsert_progress(&pool, &uid, "m1", 300_000, Some(TWO_HOURS)).unwrap();
        upsert_progress(&pool, &uid, "m2", 600_000, Some(TWO_HOURS)).unwrap();

        assert_eq!(rail(&pool, &uid, WatchThresholds::default()), vec!["m2"]);
    }

    #[test]
    fn a_resume_threshold_of_zero_keeps_every_title_past_the_floor() {
        let (pool, uid) = pool_with_user();
        let thresholds = WatchThresholds {
            resume_percent: 0,
            ..WatchThresholds::default()
        };

        upsert_progress(&pool, &uid, "m1", 300_000, Some(TWO_HOURS)).unwrap();

        assert_eq!(rail(&pool, &uid, thresholds), vec!["m1"]);
    }

    #[test]
    fn a_position_saved_without_a_runtime_is_judged_against_the_catalogue_one() {
        let (pool, uid) = pool_with_user();
        seed_movie(&pool, "m2");
        pool.sql("UPDATE items SET duration_ms = 7200000");

        upsert_progress(&pool, &uid, "m1", 7_000_000, None).unwrap();
        upsert_progress(&pool, &uid, "m2", 200_000, Some(0)).unwrap();

        assert!(rail(&pool, &uid, WatchThresholds::default()).is_empty());
    }

    #[test]
    fn a_next_episode_barely_started_is_still_the_one_offered() {
        let (pool, uid) = pool_with_user();
        seed_show(&pool, "s1", "e", 3);
        mark_watched(&pool, &uid, "e1").unwrap();

        upsert_progress(&pool, &uid, "e2", 10_000, Some(1_200_000)).unwrap();
        let cw = continue_watching(&pool, &uid, WatchThresholds::default()).unwrap();

        let ids: Vec<&str> = cw.iter().map(|c| c.item.id.as_str()).collect();
        assert_eq!(ids, vec!["e2"]);
        assert_eq!(cw[0].position_ms, 0);
    }
}
