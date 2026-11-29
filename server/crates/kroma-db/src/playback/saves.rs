//! The positions a player saves, written later and many at a time, and what the
//! watched rule reads about an item to judge one before it is written.

use anyhow::Result;
use kroma_domain::{ProgressEntry, WatchThresholds};
use rusqlite::{Connection, Row, TransactionBehavior, params};

use super::stamped::{Stopped, write_progress, write_watched};
use crate::Pool;

const ITEM_MARKS: &str = "SELECT (SELECT duration_ms FROM items WHERE id = ?1), \
     (SELECT start_ms FROM markers WHERE item_id = ?1 AND kind = 'credits')";

const STILL_THERE: &str = "SELECT EXISTS (SELECT 1 FROM users WHERE id = ?1) \
     AND EXISTS (SELECT 1 FROM items WHERE id = ?2)";

/// A position a player saved for one account and item, stamped with when, and
/// whether it finished the item.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PositionSave {
    pub user_id: String,
    pub item_id: String,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    pub updated_at: String,
    pub finished: bool,
}

/// What the watched rule reads about an item: its runtime, and where its
/// credits start.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ItemMarks {
    pub runtime_ms: Option<i64>,
    pub credits_ms: Option<i64>,
}

/// Writes every save in one transaction, each with the time it carries. A
/// finished save also flags its item watched at that time, position kept. A
/// save whose account or item is gone is skipped.
pub fn write_saves(pool: &Pool, saves: &[PositionSave]) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    for save in saves {
        write_save(&tx, save)?;
    }
    tx.commit()?;
    Ok(())
}

fn write_save(conn: &Connection, save: &PositionSave) -> rusqlite::Result<()> {
    let (user_id, item_id) = (save.user_id.as_str(), save.item_id.as_str());
    if !conn.query_row(STILL_THERE, params![user_id, item_id], |r| r.get(0))? {
        return Ok(());
    }
    let stopped = Stopped {
        position_ms: save.position_ms,
        duration_ms: save.duration_ms,
        updated_at: &save.updated_at,
    };
    write_progress(conn, user_id, item_id, &stopped)?;
    if save.finished {
        write_watched(conn, user_id, item_id, &save.updated_at)?;
    }
    Ok(())
}

/// The [`ItemMarks`] of `item_id`, in one read. An unknown item has neither.
pub fn item_marks(pool: &Pool, item_id: &str) -> Result<ItemMarks> {
    let marks = pool
        .get()?
        .query_row(ITEM_MARKS, params![item_id], row_to_marks)?;
    Ok(marks)
}

fn row_to_marks(r: &Row) -> rusqlite::Result<ItemMarks> {
    Ok(ItemMarks {
        runtime_ms: r.get(0)?,
        credits_ms: r.get(1)?,
    })
}

/// `save` as [`super::get_progress`] will read it once it is written, judged
/// against `thresholds`.
pub fn judge_save(
    pool: &Pool,
    save: &PositionSave,
    thresholds: WatchThresholds,
) -> Result<ProgressEntry> {
    let sql = format!(
        "SELECT p.item_id,p.position_ms,p.duration_ms,p.updated_at,{} FROM \
         (SELECT ?1 AS item_id, ?2 AS position_ms, ?3 AS duration_ms, ?4 AS updated_at) p",
        super::resumable_sql(thresholds)
    );
    let values = params![
        save.item_id,
        save.position_ms,
        save.duration_ms,
        save.updated_at
    ];
    let entry = pool
        .get()?
        .query_row(&sql, values, super::row_to_progress)?;
    Ok(entry)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::playback::test_support::*;
    use crate::playback::{get_progress, list_watched};
    use kroma_domain::MarkerKind;

    #[test]
    fn saves_are_written_together_each_with_its_own_time() {
        let (pool, uid) = pool_with_user();
        seed_movie(&pool, "m2");
        let later = PositionSave {
            updated_at: "2021-01-02T00:00:00Z".into(),
            ..saved(&uid, "m2", 2_000)
        };
        let saves = [saved(&uid, "m1", 1_000), later];

        write_saves(&pool, &saves).unwrap();

        let read = |id| {
            let entry = get_progress(&pool, (&uid, id), WatchThresholds::default()).unwrap();
            entry.map(|entry| (entry.position_ms, entry.updated_at))
        };
        assert_eq!(read("m1"), Some((1_000, saves[0].updated_at.clone())));
        assert_eq!(read("m2"), Some((2_000, saves[1].updated_at.clone())));
    }

    #[test]
    fn a_finished_save_flags_the_item_watched_and_keeps_the_position() {
        let (pool, uid) = pool_with_user();
        let save = PositionSave {
            finished: true,
            ..saved(&uid, "m1", 110_000)
        };

        write_saves(&pool, &[save]).unwrap();

        assert_eq!(list_watched(&pool, &uid).unwrap(), vec!["m1".to_string()]);
        let kept = get_progress(&pool, (&uid, "m1"), WatchThresholds::default()).unwrap();
        assert_eq!(kept.map(|entry| entry.position_ms), Some(110_000));
    }

    #[test]
    fn a_save_for_an_item_that_is_gone_is_skipped_and_the_rest_are_written() {
        let (pool, uid) = pool_with_user();
        let saves = [saved(&uid, "gone", 5_000), saved(&uid, "m1", 6_000)];

        write_saves(&pool, &saves).unwrap();

        let kept = get_progress(&pool, (&uid, "m1"), WatchThresholds::default()).unwrap();
        assert_eq!(kept.map(|entry| entry.position_ms), Some(6_000));
        assert!(
            get_progress(&pool, (&uid, "gone"), WatchThresholds::default())
                .unwrap()
                .is_none()
        );
    }

    #[test]
    fn an_items_marks_are_its_runtime_and_where_its_credits_start() {
        let (pool, _uid) = pool_with_user();
        pool.get()
            .unwrap()
            .execute("UPDATE items SET duration_ms = 100000 WHERE id = 'm1'", [])
            .unwrap();
        crate::set_marker(&pool, "m1", MarkerKind::Credits, 70_000, 100_000, "video").unwrap();

        let marks = [
            item_marks(&pool, "m1").unwrap(),
            item_marks(&pool, "unknown").unwrap(),
        ];

        let known = ItemMarks {
            runtime_ms: Some(100_000),
            credits_ms: Some(70_000),
        };
        assert_eq!(marks, [known, ItemMarks::default()]);
    }

    #[test]
    fn a_save_not_yet_written_says_whether_it_resumes_as_a_written_one_would() {
        let (pool, uid) = pool_with_user();
        crate::set_marker(
            &pool,
            "m1",
            MarkerKind::Credits,
            800_000,
            1_000_000,
            "video",
        )
        .unwrap();
        let resumes = |position_ms| {
            let save = PositionSave {
                duration_ms: Some(1_000_000),
                ..saved(&uid, "m1", position_ms)
            };
            judge_save(&pool, &save, WatchThresholds::default())
                .unwrap()
                .resumable
        };

        let verdicts = [40_000, 60_000, 799_000, 800_000].map(resumes);

        assert_eq!(verdicts, [false, true, true, false]);
    }
}
