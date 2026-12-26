//! Every dated thing each viewer did with a title, so a job can rebuild what a
//! viewer had done by any earlier day.

use anyhow::Result;
use kroma_domain::playback::Reaction;

use crate::Pool;

/// What one event says about a title.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Viewing {
    /// Progress on one item: whether the watched rule counts it finished, and
    /// how far it got, on 0..1.
    Progress { finished: bool, ratio: f32 },
    /// A play session started.
    Play,
    /// Saved to the viewer's list.
    Saved,
    /// Said what they think of it.
    Reacted(Reaction),
}

impl Viewing {
    /// Whether it means the title was played, however little of it.
    pub fn is_watching(self) -> bool {
        matches!(self, Self::Progress { .. } | Self::Play)
    }
}

/// One dated event, folded to its movie or show as [`super::engagements`] folds.
#[derive(Debug, Clone, PartialEq)]
pub struct ViewingEvent {
    pub user_id: String,
    /// The movie or the show.
    pub title: String,
    /// The movie or the episode.
    pub item: String,
    /// Unix seconds, `0` when the stamp cannot be read.
    pub at: i64,
    pub what: Viewing,
}

fn events_sql(played_percent: i64) -> String {
    let finished = crate::playback::finished_sql(played_percent);
    format!(
        "SELECT p.user_id, COALESCE(i.show_id, p.item_id), p.item_id, \
                CAST(strftime('%s', p.updated_at) AS INTEGER), 'progress', \
                CASE WHEN {finished} THEN 1 ELSE 0 END, \
                CASE WHEN COALESCE(p.duration_ms, i.duration_ms, 0) > 0 \
                     THEN MIN(1.0, p.position_ms * 1.0 / COALESCE(p.duration_ms, i.duration_ms)) \
                     ELSE 0.0 END \
           FROM progress p JOIN items i ON i.id = p.item_id \
         UNION ALL \
         SELECT w.user_id, COALESCE(i.show_id, w.item_id), w.item_id, \
                CAST(strftime('%s', w.watched_at) AS INTEGER), 'progress', 1, 1.0 \
           FROM watched w LEFT JOIN items i ON i.id = w.item_id \
         UNION ALL \
         SELECT ph.user_id, COALESCE(i.show_id, ph.item_id), ph.item_id, ph.started_at, 'play', 0, 0.0 \
           FROM play_history ph LEFT JOIN items i ON i.id = ph.item_id \
          WHERE ph.user_id IS NOT NULL AND ph.item_id IS NOT NULL \
         UNION ALL \
         SELECT user_id, item_id, item_id, CAST(strftime('%s', added_at) AS INTEGER), 'saved', 0, 0.0 \
           FROM my_list \
         UNION ALL \
         SELECT user_id, title_id, title_id, at, 'reacted', score, 0.0 FROM reactions \
         ORDER BY 4"
    )
}

fn event(r: &rusqlite::Row<'_>) -> rusqlite::Result<ViewingEvent> {
    Ok(ViewingEvent {
        user_id: r.get(0)?,
        title: r.get(1)?,
        item: r.get(2)?,
        at: r.get::<_, Option<i64>>(3)?.unwrap_or(0),
        what: what(r)?,
    })
}

fn what(r: &rusqlite::Row<'_>) -> rusqlite::Result<Viewing> {
    Ok(match r.get::<_, String>(4)?.as_str() {
        "play" => Viewing::Play,
        "saved" => Viewing::Saved,
        "reacted" => Viewing::Reacted(Reaction::from_score(r.get(5)?).unwrap_or(Reaction::Like)),
        _ => Viewing::Progress {
            finished: r.get::<_, i64>(5)? == 1,
            ratio: r.get::<_, f64>(6)? as f32,
        },
    })
}

/// Every viewer's events, oldest first. It reads every progress, watched, play,
/// saved and reaction row, so it is for a job and never for a request.
pub fn viewing_events(pool: &Pool, played_percent: i64) -> Result<Vec<ViewingEvent>> {
    pool.query_map(&events_sql(played_percent), [], event)
}

#[cfg(test)]
mod tests {
    use rusqlite::params;

    use super::*;
    use crate::home::test_support::{seeded, seeded_user};

    #[test]
    fn a_viewers_progress_and_plays_come_back_dated_and_folded_to_their_title() {
        let pool = seeded();
        let user = seeded_user(&pool);
        crate::upsert_progress(&pool, &user, "c1", 7_000_000, Some(7_200_000)).unwrap();
        crate::upsert_progress(&pool, &user, "c2", 600_000, Some(7_200_000)).unwrap();
        pool.execute(
            "INSERT INTO play_history (id,user_id,item_id,kind,title,started_at,ended_at) \
                 VALUES ('p1',?1,'e1','episode','T',100,200)",
            params![user],
        )
        .unwrap();

        let events = viewing_events(&pool, 90).unwrap();

        assert!(events.iter().all(|e| e.user_id == user));
        let of = |item: &str| events.iter().find(|e| e.item == item).unwrap();
        assert!(matches!(of("c1").what, Viewing::Progress { finished: true, ratio } if ratio > 0.97));
        assert!(matches!(of("c2").what, Viewing::Progress { finished: false, .. }));
        assert_eq!((of("e1").title.as_str(), of("e1").at, of("e1").what), ("sh1", 100, Viewing::Play));
        assert!(events.windows(2).all(|pair| pair[0].at <= pair[1].at), "oldest first");
    }

    #[test]
    fn a_title_saved_to_the_list_comes_back_as_saved_at_its_date() {
        let pool = seeded();
        let user = seeded_user(&pool);
        pool.execute(
                "INSERT INTO my_list (user_id,item_id,added_at) VALUES (?1,'c1','2026-01-02T00:00:00Z')",
                params![user],
            )
            .unwrap();

        let events = viewing_events(&pool, 90).unwrap();

        let saved = events.iter().find(|e| e.what == Viewing::Saved).unwrap();
        assert_eq!((saved.title.as_str(), saved.at), ("c1", 1_767_312_000));
    }

    #[test]
    fn what_a_viewer_said_of_a_title_comes_back_at_the_second_they_said_it() {
        let pool = seeded();
        let user = seeded_user(&pool);
        pool.execute(
            "INSERT INTO reactions (user_id,title_id,score,at) VALUES (?1,'c1',-1,50), (?1,'c2',2,60)",
            params![user],
        )
        .unwrap();

        let events = viewing_events(&pool, 90).unwrap();

        let said: Vec<(&str, i64, Viewing)> = events.iter().map(|e| (e.title.as_str(), e.at, e.what)).collect();
        assert_eq!(
            said,
            [
                ("c1", 50, Viewing::Reacted(Reaction::NotForMe)),
                ("c2", 60, Viewing::Reacted(Reaction::Love)),
            ]
        );
    }

    #[test]
    fn only_progress_and_a_play_count_as_watching() {
        let progress = Viewing::Progress { finished: false, ratio: 0.1 };

        assert!(progress.is_watching() && Viewing::Play.is_watching());
        assert!(!Viewing::Saved.is_watching() && !Viewing::Reacted(Reaction::Love).is_watching());
    }
}
