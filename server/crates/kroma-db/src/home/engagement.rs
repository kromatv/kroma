//! What one viewer did with each title, folded per movie or show: the raw
//! material of their taste.

use std::collections::HashMap;

use anyhow::Result;
use kroma_domain::playback::Reaction;
use rusqlite::{Connection, Row, params};

use crate::{Pool, Statements};

pub(super) const PLAYS: &str = "SELECT COALESCE(i.show_id, ph.item_id), COUNT(*), MAX(ph.ended_at) \
    FROM play_history ph LEFT JOIN items i ON i.id = ph.item_id \
    WHERE ph.user_id = ?1 AND ph.item_id IS NOT NULL GROUP BY 1";

const CHOSEN: &str = "SELECT item_id, CAST(strftime('%s', added_at) AS INTEGER), 0 \
    FROM my_list WHERE user_id = ?1 \
    UNION ALL SELECT title_id, at, score FROM reactions WHERE user_id = ?1";

pub(super) const HOUSEHOLD_PLAYS: &str = "SELECT DISTINCT ph.user_id, COALESCE(i.show_id, ph.item_id) \
    FROM play_history ph LEFT JOIN items i ON i.id = ph.item_id \
    WHERE ph.user_id IS NOT NULL AND ph.item_id IS NOT NULL";

/// One viewer's history with one movie or one show. An episode folds into its
/// show, so a binge reads as one strong entry and not as a row of weak ones.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Engagement {
    /// Episodes (or the movie itself) started at all.
    pub started: u32,
    /// Of those, the ones finished by the watched rule or marked watched.
    pub finished: u32,
    /// How far the furthest unfinished one got, on 0..1.
    pub furthest: f32,
    /// Play sessions recorded.
    pub plays: u32,
    /// Unix seconds of the latest sign of life, `0` when none carries a stamp.
    pub last_at: i64,
    /// Saved to their list.
    pub listed: bool,
    /// What they said of it by hand, if anything.
    pub reaction: Option<Reaction>,
}

impl Engagement {
    fn stamp(&mut self, at: Option<i64>) {
        self.last_at = self.last_at.max(at.unwrap_or(0));
    }
}

/// Every table [`titles_played`] reads.
pub const TITLES_PLAYED_FROM: &[&str] = &["progress", "watched", "items", "markers", "play_history"];

/// Every title `user_id` has touched, keyed by movie or show id.
pub fn engagements(
    pool: &Pool,
    user_id: &str,
    played_percent: i64,
) -> Result<HashMap<String, Engagement>> {
    with_choices(pool, user_id, titles_played(pool, user_id, played_percent)?)
}

/// What `user_id` played, keyed by movie or show id: their [`engagements`]
/// before what they saved and what they said of it.
pub fn titles_played(
    pool: &Pool,
    user_id: &str,
    played_percent: i64,
) -> Result<HashMap<String, Engagement>> {
    let conn = pool.get()?;
    let mut seen = touched(&conn, user_id, played_percent)?;
    fold_plays(&conn, user_id, &mut seen)?;
    Ok(seen)
}

/// `played` with what `user_id` saved and what they said of each title.
pub fn with_choices(
    pool: &Pool,
    user_id: &str,
    mut played: HashMap<String, Engagement>,
) -> Result<HashMap<String, Engagement>> {
    let conn = pool.get()?;
    fold_choices(&conn, user_id, &mut played)?;
    Ok(played)
}

fn touched(
    conn: &Connection,
    user_id: &str,
    played_percent: i64,
) -> rusqlite::Result<HashMap<String, Engagement>> {
    let finished = crate::playback::finished_sql(played_percent);
    let sql = format!(
        "WITH touched(ent, item, done, ratio, at) AS ( \
           SELECT COALESCE(i.show_id, p.item_id), p.item_id, \
                  CASE WHEN {finished} THEN 1 ELSE 0 END, \
                  CASE WHEN COALESCE(p.duration_ms, i.duration_ms, 0) > 0 \
                       THEN MIN(1.0, p.position_ms * 1.0 / COALESCE(p.duration_ms, i.duration_ms)) \
                       ELSE 0.0 END, \
                  CAST(strftime('%s', p.updated_at) AS INTEGER) \
             FROM progress p JOIN items i ON i.id = p.item_id WHERE p.user_id = ?1 \
           UNION ALL \
           SELECT COALESCE(i.show_id, w.item_id), w.item_id, 1, 1.0, \
                  CAST(strftime('%s', w.watched_at) AS INTEGER) \
             FROM watched w LEFT JOIN items i ON i.id = w.item_id WHERE w.user_id = ?1) \
         SELECT ent, COUNT(DISTINCT item), \
                COUNT(DISTINCT CASE WHEN done = 1 THEN item END), \
                MAX(CASE WHEN done = 0 THEN ratio ELSE 0.0 END), MAX(at) \
           FROM touched GROUP BY ent"
    );
    conn.query_map(&sql, params![user_id], |r| Ok((r.get(0)?, engagement(r)?)))
}

fn engagement(r: &Row<'_>) -> rusqlite::Result<Engagement> {
    Ok(Engagement {
        started: r.get(1)?,
        finished: r.get(2)?,
        furthest: r.get::<_, Option<f64>>(3)?.unwrap_or(0.0) as f32,
        last_at: r.get::<_, Option<i64>>(4)?.unwrap_or(0),
        ..Engagement::default()
    })
}

fn fold_plays(
    conn: &Connection,
    user_id: &str,
    seen: &mut HashMap<String, Engagement>,
) -> rusqlite::Result<()> {
    let played: Vec<(String, u32, Option<i64>)> = conn.query_map(PLAYS, params![user_id], |r| {
        Ok((r.get(0)?, r.get(1)?, r.get(2)?))
    })?;
    for (title, plays, at) in played {
        let entry = seen.entry(title).or_default();
        entry.plays = plays;
        entry.stamp(at);
    }
    Ok(())
}

fn fold_choices(
    conn: &Connection,
    user_id: &str,
    seen: &mut HashMap<String, Engagement>,
) -> rusqlite::Result<()> {
    let chosen: Vec<(String, Option<i64>, i64)> =
        conn.query_map(CHOSEN, params![user_id], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?))
        })?;
    for (title, at, score) in chosen {
        let entry = seen.entry(title).or_default();
        match Reaction::from_score(score) {
            Some(reaction) => entry.reaction = Some(reaction),
            None => entry.listed = true,
        }
        entry.stamp(at);
    }
    Ok(())
}

/// Which titles each viewer of the household played, as `(user, movie or show)`
/// pairs: what "people who watch what you watch" is computed from.
pub fn household_plays(pool: &Pool) -> Result<Vec<(String, String)>> {
    pool.query_map(HOUSEHOLD_PLAYS, [], |r| Ok((r.get(0)?, r.get(1)?)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::home::test_support::{seeded, seeded_user};

    #[test]
    fn a_finished_film_and_a_sampled_one_read_differently() {
        let pool = seeded();
        let user = seeded_user(&pool);
        crate::upsert_progress(&pool, &user, "c1", 7_000_000, Some(7_200_000)).unwrap();
        crate::upsert_progress(&pool, &user, "c2", 600_000, Some(7_200_000)).unwrap();

        let seen = engagements(&pool, &user, 90).unwrap();

        assert_eq!((seen["c1"].started, seen["c1"].finished), (1, 1));
        assert_eq!((seen["c2"].started, seen["c2"].finished), (1, 0));
        assert!((seen["c2"].furthest - 600_000.0 / 7_200_000.0).abs() < 1e-4);
        assert!(seen["c1"].last_at > 0);
    }

    #[test]
    fn an_episode_folds_into_its_show_and_is_counted_once() {
        let pool = seeded();
        let user = seeded_user(&pool);
        crate::upsert_progress(&pool, &user, "e1", 3_000_000, Some(3_000_000)).unwrap();
        crate::mark_watched(&pool, &user, "e1").unwrap();

        let seen = engagements(&pool, &user, 90).unwrap();

        assert!(!seen.contains_key("e1"));
        assert_eq!((seen["sh1"].started, seen["sh1"].finished), (1, 1));
    }

    #[test]
    fn a_saved_title_and_a_replayed_one_carry_their_own_marks() {
        let pool = seeded();
        let user = seeded_user(&pool);
        crate::add_to_list(&pool, &user, "c2").unwrap();
        let conn = pool.get().unwrap();
        for id in ["p1", "p2"] {
            conn.execute(
                "INSERT INTO play_history (id,user_id,item_id,kind,title,started_at,ended_at) \
                 VALUES (?1,?2,'c1','movie','T',0,500)",
                params![id, user],
            )
            .unwrap();
        }
        drop(conn);

        let seen = engagements(&pool, &user, 90).unwrap();

        assert!(seen["c2"].listed);
        assert_eq!(seen["c2"].started, 0);
        assert_eq!(seen["c1"].plays, 2);
        assert_eq!(seen["c1"].last_at, 500);
    }

    #[test]
    fn a_loved_title_reads_as_loved_and_not_as_listed() {
        let pool = seeded();
        let user = seeded_user(&pool);
        crate::react(&pool, &user, ("c1", Reaction::Love)).unwrap();

        let seen = engagements(&pool, &user, 90).unwrap();

        assert_eq!(seen["c1"].reaction, Some(Reaction::Love));
        assert!(!seen["c1"].listed);
        assert!(seen["c1"].last_at > 0);
    }

    #[test]
    fn a_mark_whose_date_cannot_be_read_has_no_moment() {
        let pool = seeded();
        let user = seeded_user(&pool);
        crate::upsert_progress(&pool, &user, "c1", 600_000, Some(7_200_000)).unwrap();
        crate::add_to_list(&pool, &user, "c2").unwrap();
        pool.sql("UPDATE progress SET updated_at = 'soon'; UPDATE my_list SET added_at = 'soon'");

        let seen = engagements(&pool, &user, 90).unwrap();

        assert_eq!((seen["c1"].last_at, seen["c2"].last_at), (0, 0));
        assert_eq!(
            crate::home::viewing::viewing_events(&pool, 90).unwrap()[0].at,
            0
        );
    }

    #[test]
    fn somebody_else_s_history_is_not_theirs() {
        let pool = seeded();
        let user = seeded_user(&pool);
        crate::upsert_progress(&pool, &user, "c1", 7_000_000, Some(7_200_000)).unwrap();

        assert!(engagements(&pool, "nobody", 90).unwrap().is_empty());
    }

    #[test]
    fn the_household_s_plays_fold_episodes_and_drop_anonymous_ones() {
        let pool = seeded();
        let conn = pool.get().unwrap();
        for (id, user, item) in [
            ("p1", Some("u1"), "e1"),
            ("p2", Some("u1"), "e1"),
            ("p3", None, "c1"),
        ] {
            conn.execute(
                "INSERT INTO play_history (id,user_id,item_id,kind,title,started_at,ended_at) \
                 VALUES (?1,?2,?3,'movie','T',0,1)",
                params![id, user, item],
            )
            .unwrap();
        }
        drop(conn);

        let plays = household_plays(&pool).unwrap();

        assert_eq!(plays, [("u1".to_string(), "sh1".to_string())]);
    }

    #[test]
    fn an_older_play_leaves_the_latest_sign_of_life_alone() {
        let pool = seeded();
        let user = seeded_user(&pool);
        crate::upsert_progress(&pool, &user, "c1", 600_000, Some(7_200_000)).unwrap();
        pool.execute(
            "INSERT INTO play_history (id,user_id,item_id,kind,title,started_at,ended_at) \
                 VALUES ('p1',?1,'c1','movie','T',0,500)",
            params![user],
        )
        .unwrap();

        let seen = engagements(&pool, &user, 90).unwrap();

        assert_eq!(seen["c1"].plays, 1);
        assert!(seen["c1"].last_at > 500);
    }
}
