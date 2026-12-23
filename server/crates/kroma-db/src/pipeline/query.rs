//! Ledger read / status queries: per-stage tallies, per-subject status rollups,
//! and the lean row-mappers that back the pipeline elements list. All read-only.

use std::collections::HashMap;

use anyhow::Result;
use rusqlite::{params, params_from_iter};

use crate::Pool;
use kroma_domain::{PipelineTaskView, StageStat};

mod elements;
mod file_sigs;

#[cfg(test)]
mod test_support;

pub use elements::*;
pub use file_sigs::recorded_file_sigs;

/// Per-stage status tally `(pending, running, done, failed, blocked)`.
pub fn counts(pool: &Pool, stage: &str) -> Result<(i64, i64, i64, i64, i64)> {
    let tally: HashMap<String, i64> = pool.query_map(
        "SELECT status, COUNT(*) FROM pipeline_tasks WHERE stage=?1 GROUP BY status",
        params![stage],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    let of = |status: &str| tally.get(status).copied().unwrap_or(0);
    Ok((
        of("pending"),
        of("running"),
        of("done"),
        of("failed"),
        of("blocked"),
    ))
}

/// The `StageStat` for one stage (counts + identity), for the API + WS event.
pub fn stage_stat(pool: &Pool, stage: &str, key: &str, subject_kind: &str) -> Result<StageStat> {
    let (pending, running, done, failed, blocked) = counts(pool, stage)?;
    Ok(StageStat {
        stage: stage.to_string(),
        key: key.to_string(),
        subject_kind: subject_kind.to_string(),
        pending,
        running,
        done,
        failed,
        blocked,
    })
}

/// Every task of one stage as `subject_id -> (status, error)`. Bulk map for the
/// pipeline elements list (overlays the ledger's running/failed/pending states,
/// with the failure message, onto the cheap artifact signals).
pub fn stage_statuses(
    pool: &Pool,
    stage: &str,
) -> Result<HashMap<String, (String, Option<String>)>> {
    pool.query_map(
        "SELECT subject_id, status, error FROM pipeline_tasks WHERE stage=?1",
        params![stage],
        |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?))),
    )
}

/// The ledger status of one task, or `None` if no task exists for it yet.
pub fn task_status(pool: &Pool, stage: &str, subject_id: &str) -> Result<Option<String>> {
    pool.query_optional(
        "SELECT status FROM pipeline_tasks WHERE stage=?1 AND subject_id=?2",
        params![stage, subject_id],
        |r| r.get(0),
    )
}

const WORST_FIRST: [&str; 4] = ["failed", "running", "pending", "done"];

/// The "worst" ledger status across several subjects of one stage, by severity
/// (`failed` > `running` > `pending` > `done`), or `None` if none has a task.
/// Used to roll a show's per-episode/per-file tasks up to one treatment state.
/// ONE query over the whole subject set (was N+1: a connection+query per id),
/// backed by the `(stage, subject_id)` index.
pub fn worst_status(pool: &Pool, stage: &str, subject_ids: &[String]) -> Result<Option<String>> {
    if subject_ids.is_empty() {
        return Ok(None);
    }
    let placeholders = crate::placeholders(subject_ids.len());
    let sql = format!(
        "SELECT subject_id, status FROM pipeline_tasks \
         WHERE stage=? AND subject_id IN ({placeholders})"
    );
    let binds = std::iter::once(stage).chain(subject_ids.iter().map(String::as_str));
    let statuses: Vec<String> = pool.query_map(&sql, params_from_iter(binds), |r| r.get(1))?;
    let rank = |status: &String| WORST_FIRST.iter().position(|worse| worse == status);
    Ok(statuses
        .into_iter()
        .min_by_key(|status| rank(status).unwrap_or(WORST_FIRST.len())))
}

/// Failed tasks for a stage's drill-down (newest failure first). `title` is left
/// as the raw id here; the API layer resolves it against the catalog.
pub fn failed_tasks(pool: &Pool, stage: &str, limit: usize) -> Result<Vec<PipelineTaskView>> {
    pool.query_map(
        "SELECT subject_kind, subject_id, status, attempts, error, finished_at \
         FROM pipeline_tasks WHERE stage=?1 AND status='failed' \
         ORDER BY finished_at DESC LIMIT ?2",
        params![stage, limit as i64],
        |r| {
            let subject_id: String = r.get(1)?;
            Ok(PipelineTaskView {
                stage: stage.to_string(),
                subject_kind: r.get(0)?,
                title: subject_id.clone(),
                subject_id,
                status: r.get(2)?,
                attempts: r.get(3)?,
                error: r.get(4)?,
                finished_at: r.get(5)?,
            })
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pipeline::query::test_support::*;

    #[test]
    fn stage_stat_statuses_and_worst() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            task(&conn, "st", "f1", "done", None, Some(100));
            task(&conn, "st", "f2", "pending", None, None);
            task(&conn, "st", "f3", "failed", Some("boom"), Some(500));
            task(&conn, "st", "f4", "running", None, None);
        }
        let stat = stage_stat(&p, "st", "the-key", "file").unwrap();
        assert_eq!(
            (
                stat.pending,
                stat.running,
                stat.done,
                stat.failed,
                stat.blocked
            ),
            (1, 1, 1, 1, 0)
        );
        assert_eq!(stat.key, "the-key");

        let map = stage_statuses(&p, "st").unwrap();
        assert_eq!(map["f3"], ("failed".to_string(), Some("boom".to_string())));
        assert_eq!(map["f1"].0, "done");

        assert_eq!(
            task_status(&p, "st", "f3").unwrap().as_deref(),
            Some("failed")
        );
        assert!(task_status(&p, "st", "ghost").unwrap().is_none());

        // worst_status ranks failed > running > pending > done.
        assert_eq!(
            worst_status(&p, "st", &["f1".into(), "f2".into(), "f3".into()])
                .unwrap()
                .as_deref(),
            Some("failed")
        );
        assert_eq!(
            worst_status(&p, "st", &["f1".into()]).unwrap().as_deref(),
            Some("done")
        );
        assert!(worst_status(&p, "st", &[]).unwrap().is_none());
        assert!(worst_status(&p, "st", &["ghost".into()]).unwrap().is_none());
    }

    #[test]
    fn a_blocked_task_is_counted_and_ranks_below_every_named_status() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            task(&conn, "st", "f1", "blocked", None, None);
            task(&conn, "st", "f2", "blocked", None, None);
            task(&conn, "st", "f3", "done", None, Some(1));
            task(&conn, "st", "f4", "quarantined", None, None);
        }
        let stat = stage_stat(&p, "st", "k", "file").unwrap();
        assert_eq!(
            (
                stat.pending,
                stat.running,
                stat.done,
                stat.failed,
                stat.blocked
            ),
            (0, 0, 1, 0, 2)
        );

        assert_eq!(
            worst_status(&p, "st", &["f1".into(), "f3".into()])
                .unwrap()
                .as_deref(),
            Some("done")
        );
        assert_eq!(
            worst_status(&p, "st", &["f4".into()]).unwrap().as_deref(),
            Some("quarantined"),
            "the only row is still the worst one"
        );
    }

    #[test]
    fn failed_tasks_newest_first() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            task(&conn, "st", "old", "failed", Some("e1"), Some(100));
            task(&conn, "st", "new", "failed", Some("e2"), Some(900));
            task(&conn, "st", "ok", "done", None, Some(500));
        }
        let failed = failed_tasks(&p, "st", 10).unwrap();
        // Only failed rows, newest finished_at first.
        assert_eq!(failed.len(), 2);
        assert_eq!(failed[0].subject_id, "new");
        assert_eq!(failed[0].title, "new"); // title defaults to the raw id
        assert_eq!(failed[0].error.as_deref(), Some("e2"));
        assert_eq!(failed[1].subject_id, "old");
    }

    #[test]
    fn a_running_task_outranks_a_pending_one_and_a_pending_one_a_done_one() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            task(&conn, "st", "f1", "done", None, Some(1));
            task(&conn, "st", "f2", "pending", None, None);
            task(&conn, "st", "f3", "running", None, None);
        }
        let worst_of = |ids: &[&str]| {
            let ids: Vec<String> = ids.iter().map(ToString::to_string).collect();
            worst_status(&p, "st", &ids).unwrap()
        };

        assert_eq!(worst_of(&["f1", "f2"]).as_deref(), Some("pending"));
        assert_eq!(worst_of(&["f1", "f2", "f3"]).as_deref(), Some("running"));
    }
}
