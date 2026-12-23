//! Bringing a stage's ledger in line with what was just enumerated.

use std::collections::{HashMap, HashSet};

use anyhow::Result;
use rusqlite::{params, Connection, TransactionBehavior};

use super::{Subject, MAX_ATTEMPTS, UNREADABLE_SIG};
use crate::{Pool, Statements};

const RECORDED: &str = "SELECT subject_id, input_sig, status, attempts, next_retry_at \
     FROM pipeline_tasks WHERE stage=?1";

const INSERT: &str = "INSERT INTO pipeline_tasks \
       (stage,subject_kind,subject_id,status,input_sig,attempts,priority,enqueued_at,updated_at) \
     VALUES (?1,?2,?3,'pending',?4,0,0,?5,?5)";

const RESTART: &str = "UPDATE pipeline_tasks SET status='pending', input_sig=?4, attempts=0, \
       error=NULL, next_retry_at=NULL, enqueued_at=?5, updated_at=?5 \
     WHERE stage=?1 AND subject_kind=?2 AND subject_id=?3";

const SIGN: &str = "UPDATE pipeline_tasks SET input_sig=?4, updated_at=?5 \
     WHERE stage=?1 AND subject_kind=?2 AND subject_id=?3";

const RETRY: &str = "UPDATE pipeline_tasks SET status='pending', updated_at=?4 \
     WHERE stage=?1 AND subject_kind=?2 AND subject_id=?3";

const FORGET: &str = "DELETE FROM pipeline_tasks WHERE stage=?1 AND subject_id=?2";

/// Reconcile a stage's ledger against the freshly-enumerated `subjects` (one
/// transaction). Insert missing subjects as `pending`; re-`pending` any whose
/// signature changed; retry `failed` rows under [`MAX_ATTEMPTS`]; delete rows for
/// subjects that no longer exist. `done`-and-unchanged and `running` rows are
/// left untouched.
pub fn reconcile(
    pool: &Pool,
    stage: &str,
    subject_kind: &str,
    subjects: &[Subject],
    now: i64,
) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let ledger = Ledger {
        conn: &tx,
        stage,
        subject_kind,
        now,
    };
    let mut recorded = ledger.recorded()?;
    for (id, sig) in subjects {
        ledger.settle(id, sig, recorded.get(id))?;
    }
    let present: HashSet<&String> = subjects.iter().map(|(id, _)| id).collect();
    recorded.retain(|id, _| !present.contains(id));
    for gone in recorded.keys() {
        tx.execute(FORGET, params![stage, gone])?;
    }
    tx.commit()?;
    Ok(())
}

struct Task {
    sig: Option<String>,
    status: String,
    attempts: i64,
    next_retry_at: Option<i64>,
}

impl Task {
    fn is_due_again(&self, now: i64) -> bool {
        self.status == "failed"
            && self.attempts < MAX_ATTEMPTS
            && self.next_retry_at.is_none_or(|at| at <= now)
    }
}

struct Ledger<'a> {
    conn: &'a Connection,
    stage: &'a str,
    subject_kind: &'a str,
    now: i64,
}

impl Ledger<'_> {
    fn recorded(&self) -> rusqlite::Result<HashMap<String, Task>> {
        self.conn.query_map(RECORDED, params![self.stage], |r| {
            let task = Task {
                sig: r.get(1)?,
                status: r.get(2)?,
                attempts: r.get(3)?,
                next_retry_at: r.get(4)?,
            };
            Ok((r.get(0)?, task))
        })
    }

    // An unreadable input (a mount blip) changes nothing, or a flapping mount
    // would re-queue the whole library on every blip.
    fn settle(&self, id: &str, sig: &str, recorded: Option<&Task>) -> rusqlite::Result<()> {
        if sig == UNREADABLE_SIG {
            return Ok(());
        }
        match recorded {
            None => self.write(INSERT, id, sig),
            Some(task) if task.status == "running" => Ok(()),
            Some(task) => self.update(id, sig, task),
        }
    }

    // A NULL old sig (a task from `enqueue`, which omits input_sig) is not a
    // change, or a just-finished reprocess would be re-run once more here.
    fn update(&self, id: &str, sig: &str, task: &Task) -> rusqlite::Result<()> {
        match task.sig.as_deref() {
            Some(old) if old != sig => return self.write(RESTART, id, sig),
            Some(_) => {}
            None => self.write(SIGN, id, sig)?,
        }
        if task.is_due_again(self.now) {
            let retried = params![self.stage, self.subject_kind, id, self.now];
            self.conn.execute(RETRY, retried)?;
        }
        Ok(())
    }

    fn write(&self, sql: &str, id: &str, sig: &str) -> rusqlite::Result<()> {
        let written = params![self.stage, self.subject_kind, id, sig, self.now];
        self.conn.execute(sql, written).map(drop)
    }
}

/// Force one subject to `pending` at (at least) `priority`, inserting the task if
/// it doesn't exist yet. The signature is left for the stage's next reconcile to
/// normalize.
pub fn enqueue(
    pool: &Pool,
    stage: &str,
    subject_kind: &str,
    id: &str,
    priority: i64,
    now: i64,
) -> Result<()> {
    pool.write(
        "INSERT INTO pipeline_tasks \
           (stage,subject_kind,subject_id,status,attempts,priority,enqueued_at,updated_at) \
         VALUES (?1,?2,?3,'pending',0,?4,?5,?5) \
         ON CONFLICT(stage,subject_kind,subject_id) DO UPDATE SET \
           status='pending', attempts=0, error=NULL, next_retry_at=NULL, \
           priority=MAX(priority, excluded.priority), \
           enqueued_at=excluded.enqueued_at, updated_at=excluded.updated_at",
        params![stage, subject_kind, id, priority, now],
    )
}

const REQUEUE_STAGE: &str =
    "UPDATE pipeline_tasks SET status='pending', attempts=0, error=NULL, input_sig=NULL, \
    next_retry_at=NULL, updated_at=?2 \
    WHERE stage=?1 AND status IN ('done','failed','blocked')";

/// Force every settled task of `stage` back to `pending`, clearing the stored
/// signature, so the stage rebuilds the whole set on its next run. For when the
/// stage's on-disk outputs were wiped out of band: the signature-based skip
/// cannot see a missing output. Leaves `pending`/`running` alone.
pub fn requeue_stage(pool: &Pool, stage: &str, now: i64) -> Result<usize> {
    pool.execute(REQUEUE_STAGE, params![stage, now])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pipeline::ops::test_support::*;
    use crate::pipeline::ops::{claim_batch, finish_batch};

    #[test]
    fn enqueue_is_idempotent_and_keeps_the_higher_priority() {
        let p = pool();
        enqueue(&p, "probe", "item", "a", 5, 1).unwrap();
        enqueue(&p, "probe", "item", "a", 1, 2).unwrap();
        assert_eq!(row(&p, "probe", "a"), ("pending".to_string(), 0, 5));
    }

    #[test]
    fn enqueue_revives_a_settled_task() {
        let p = pool();
        enqueue(&p, "probe", "item", "a", 0, 1).unwrap();
        claim_batch(&p, "probe", 10, 2).unwrap();
        finish_batch(&p, "probe", &[failed("a", "boom")], 3).unwrap();
        assert_eq!(row(&p, "probe", "a").0, "failed");

        enqueue(&p, "probe", "item", "a", 0, 4).unwrap();
        let (status, attempts, _) = row(&p, "probe", "a");
        assert_eq!(status, "pending");
        assert_eq!(attempts, 0);
        assert!(next_retry_at(&p, "probe", "a").is_none());
    }

    #[test]
    fn requeue_stage_clears_the_signature_so_the_skip_cannot_hold() {
        let p = pool();
        enqueue(&p, "probe", "item", "a", 0, 1).unwrap();
        claim_batch(&p, "probe", 10, 2).unwrap();
        finish_batch(&p, "probe", &[ok("a")], 3).unwrap();
        p.get()
            .unwrap()
            .execute(
                "UPDATE pipeline_tasks SET input_sig='sig' WHERE subject_id='a'",
                [],
            )
            .unwrap();

        assert_eq!(requeue_stage(&p, "probe", 10).unwrap(), 1);
        assert_eq!(row(&p, "probe", "a").0, "pending");
        let sig: Option<String> = p
            .get()
            .unwrap()
            .query_row(
                "SELECT input_sig FROM pipeline_tasks WHERE subject_id='a'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert!(sig.is_none());
    }

    #[test]
    fn requeue_stage_leaves_pending_and_running_alone() {
        let p = pool();
        enqueue(&p, "probe", "item", "pending1", 0, 1).unwrap();
        enqueue(&p, "probe", "item", "running1", 0, 1).unwrap();
        claim_batch(&p, "probe", 1, 2).unwrap();

        assert_eq!(requeue_stage(&p, "probe", 10).unwrap(), 0);
    }

    #[test]
    fn a_refused_update_aborts_the_whole_reconcile_instead_of_half_writing_it() {
        let p = pool();
        reconcile(&p, "probe", "item", &[("m1".into(), "sig-a".into())], 1_000).unwrap();
        p.get()
            .unwrap()
            .execute_batch(
                "CREATE TRIGGER no_update BEFORE UPDATE ON pipeline_tasks \
                 BEGIN SELECT RAISE(ABORT, 'refused'); END",
            )
            .unwrap();

        assert!(reconcile(&p, "probe", "item", &[("m1".into(), "sig-b".into())], 2_000).is_err());
        assert_eq!(row(&p, "probe", "m1").0, "pending");
    }
}
