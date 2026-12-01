//! Persistence for the background job system: schedule overrides, run records
//! and per-run log lines. All timestamps are epoch milliseconds.

use rusqlite::OptionalExtension;

use super::{params, Connection, Pool, Result, Row};

use kroma_domain::JobRun;

mod logs;
#[cfg(test)]
mod test_support;

pub use logs::*;

/// The error a run carries when a server restart cut it short.
pub const INTERRUPTED: &str = "interrupted by server restart";

const RUN_COLS: &str = "id,job_key,trigger_kind,status,started_at,finished_at,\
    progress_done,progress_total,error";

fn row_to_run(r: &Row) -> rusqlite::Result<JobRun> {
    let started_at: i64 = r.get(4)?;
    let finished_at: Option<i64> = r.get(5)?;
    Ok(JobRun {
        id: r.get(0)?,
        job_key: r.get(1)?,
        trigger: r.get(2)?,
        status: r.get(3)?,
        started_at,
        finished_at,
        duration_ms: finished_at.map(|f| f - started_at),
        progress_done: r.get(6)?,
        progress_total: r.get(7)?,
        error: r.get(8)?,
    })
}

/// Every persisted schedule override as `(key, schedule, enabled)`.
pub fn list_job_schedules(pool: &Pool) -> Result<Vec<(String, Option<String>, bool)>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare("SELECT key, schedule, enabled FROM job_schedules")?;
    let rows = stmt.query_map([], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, Option<String>>(1)?,
            r.get::<_, i64>(2)? != 0,
        ))
    })?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

pub fn upsert_job_schedule(
    pool: &Pool,
    key: &str,
    schedule: Option<&str>,
    enabled: bool,
) -> Result<()> {
    let conn = pool.get()?;
    conn.execute(
        "INSERT INTO job_schedules (key, schedule, enabled, updated_at) \
         VALUES (?1, ?2, ?3, ?4) \
         ON CONFLICT(key) DO UPDATE SET \
            schedule=excluded.schedule, enabled=excluded.enabled, updated_at=excluded.updated_at",
        params![key, schedule, enabled as i64, kroma_primitives::now_ms()],
    )?;
    Ok(())
}

pub fn insert_job_run(
    pool: &Pool,
    id: &str,
    key: &str,
    trigger: &str,
    started_ms: i64,
) -> Result<()> {
    let conn = pool.get()?;
    conn.execute(
        "INSERT INTO job_runs (id, job_key, trigger_kind, status, started_at) \
         VALUES (?1, ?2, ?3, 'running', ?4)",
        params![id, key, trigger, started_ms],
    )?;
    Ok(())
}

/// A run as it was started, so its finish can be recorded even when the start
/// row never landed.
#[derive(Clone, Copy)]
pub struct RunStart<'a> {
    pub id: &'a str,
    pub key: &'a str,
    pub trigger: &'a str,
    pub started_ms: i64,
}

/// How a run ended, with the journal it had not written yet and, when its
/// job is due a prune, how many of its runs to keep.
pub struct RunEnd<'a> {
    pub start: RunStart<'a>,
    pub status: &'a str,
    pub finished_ms: i64,
    pub error: Option<&'a str>,
    pub journal: RunJournal<'a>,
    pub keep: Option<usize>,
}

impl<'a> RunEnd<'a> {
    /// An end with no error, nothing left to write and no prune.
    pub fn new(start: RunStart<'a>, status: &'a str, finished_ms: i64) -> Self {
        Self {
            start,
            status,
            finished_ms,
            error: None,
            journal: RunJournal::default(),
            keep: None,
        }
    }
}

/// Records a run's end in one transaction: its terminal row (inserted if its
/// start was lost), the rest of its journal, and the prune when `keep` is set.
pub fn end_job_run(pool: &Pool, end: &RunEnd<'_>) -> Result<()> {
    in_transaction(pool, |conn| {
        finish_in(conn, end)?;
        journal_in(conn, end.start.id, &end.journal)?;
        end.keep
            .map_or(Ok(()), |keep| prune_in(conn, end.start.key, keep))
    })
}

fn finish_in(conn: &Connection, end: &RunEnd<'_>) -> Result<()> {
    let run = &end.start;
    conn.execute(
        "INSERT INTO job_runs (id, job_key, trigger_kind, status, started_at, finished_at, error) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) \
         ON CONFLICT(id) DO UPDATE SET status=excluded.status, \
           finished_at=excluded.finished_at, error=excluded.error",
        params![
            run.id,
            run.key,
            run.trigger,
            end.status,
            run.started_ms,
            end.finished_ms,
            end.error
        ],
    )?;
    Ok(())
}

fn in_transaction<T>(pool: &Pool, write: impl FnOnce(&Connection) -> Result<T>) -> Result<T> {
    let mut conn = pool.get()?;
    let tx = conn.transaction()?;
    let written = write(&tx)?;
    tx.commit()?;
    Ok(written)
}

/// Whether `e` is SQLite saying another connection holds the lock, which a
/// later attempt can get past.
pub fn is_busy(e: &anyhow::Error) -> bool {
    matches!(
        e.downcast_ref::<rusqlite::Error>()
            .and_then(rusqlite::Error::sqlite_error_code),
        Some(rusqlite::ErrorCode::DatabaseBusy | rusqlite::ErrorCode::DatabaseLocked)
    )
}

/// The ladder [`retry_busy`] is given for a write that must not be lost: the
/// pool's own 30 s wait for the lock already covers a slow commit, so these delays are
/// what a scan or an enrichment pass holding the lock for minutes needs.
pub const BUSY_RETRY_MS: [u64; 3] = [1_000, 5_000, 15_000];

/// Runs `f`, and runs it again after each delay in `delays_ms` for as long as
/// it fails with [`is_busy`]. Any other error, or the busy error that outlasts
/// the delays, is returned.
pub fn retry_busy<T>(delays_ms: &[u64], mut f: impl FnMut() -> Result<T>) -> Result<T> {
    let mut delays = delays_ms.iter();
    loop {
        match f() {
            Err(e) if is_busy(&e) => match delays.next() {
                Some(&ms) => std::thread::sleep(std::time::Duration::from_millis(ms)),
                None => return Err(e),
            },
            done => return done,
        }
    }
}

/// Whether the run of `key` before `run_id` also failed. A run a restart cut
/// short does not count: it says nothing about the job.
pub fn previous_run_failed(pool: &Pool, key: &str, run_id: &str) -> Result<bool> {
    let conn = pool.get()?;
    let status: Option<String> = conn
        .query_row(
            "SELECT status FROM job_runs WHERE job_key=?1 AND id<>?2 \
               AND status<>'running' AND COALESCE(error,'')<>?3 \
             ORDER BY started_at DESC LIMIT 1",
            params![key, run_id, INTERRUPTED],
            |r| r.get(0),
        )
        .optional()?;
    Ok(status.as_deref() == Some("failed"))
}

/// Newest first.
pub fn list_job_runs(pool: &Pool, key: &str, limit: usize) -> Result<Vec<JobRun>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(&format!(
        "SELECT {RUN_COLS} FROM job_runs WHERE job_key=?1 ORDER BY started_at DESC LIMIT ?2",
    ))?;
    let rows = stmt.query_map(params![key, limit as i64], row_to_run)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

pub fn last_job_run(pool: &Pool, key: &str) -> Result<Option<JobRun>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(&format!(
        "SELECT {RUN_COLS} FROM job_runs WHERE job_key=?1 ORDER BY started_at DESC LIMIT 1",
    ))?;
    let mut rows = stmt.query_map(params![key], row_to_run)?;
    match rows.next() {
        Some(r) => Ok(Some(r?)),
        None => Ok(None),
    }
}

/// Mark every run still flagged `running` as `failed`; called once at startup, since
/// in-process run state does not survive a restart and such a row would otherwise
/// stay `running` forever. Returns how many were fixed.
pub fn reconcile_running_runs(pool: &Pool) -> Result<usize> {
    let conn = pool.get()?;
    let now = kroma_primitives::now_ms();
    // Collect the stranded ids first, to leave an explanatory line in each run's own
    // log rather than have it stop mid-stream with no reason.
    let ids: Vec<String> = {
        let mut stmt = conn.prepare("SELECT id FROM job_runs WHERE status='running'")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.collect::<rusqlite::Result<Vec<_>>>()?
    };
    for id in &ids {
        let _ = conn.execute(
            "INSERT INTO job_logs (run_id, ts, level, message) VALUES (?1, ?2, 'error', ?3)",
            params![
                id,
                now,
                "run interrupted by a server restart before it could finish (not a job error); trigger it again to build the remaining work"
            ],
        );
    }
    let n = conn.execute(
        "UPDATE job_runs SET status='failed', finished_at=?1, error=?2 WHERE status='running'",
        params![now, INTERRUPTED],
    )?;
    Ok(n)
}

const CUT_SHORT: &str = "SELECT job_key FROM job_runs r WHERE error=?1 \
     AND started_at=(SELECT MAX(started_at) FROM job_runs WHERE job_key=r.job_key)";

/// The jobs whose newest run a restart cut short.
pub fn interrupted_jobs(pool: &Pool) -> Result<Vec<String>> {
    let conn = pool.get()?;
    let keys = conn
        .prepare(CUT_SHORT)?
        .query_map([INTERRUPTED], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(keys)
}

const OLDER_RUNS: &str = "SELECT id FROM job_runs WHERE job_key=?1 AND id NOT IN \
     (SELECT id FROM job_runs WHERE job_key=?1 ORDER BY started_at DESC LIMIT ?2)";

/// Drop all but the newest `keep` runs for a job, and the logs of the runs it
/// drops, in one write.
pub fn prune_job_runs(pool: &Pool, key: &str, keep: usize) -> Result<()> {
    in_transaction(pool, |conn| prune_in(conn, key, keep))
}

fn prune_in(conn: &Connection, key: &str, keep: usize) -> Result<()> {
    let args = params![key, keep as i64];
    conn.execute(
        &format!("DELETE FROM job_logs WHERE run_id IN ({OLDER_RUNS})"),
        args,
    )?;
    conn.execute(
        &format!("DELETE FROM job_runs WHERE id IN ({OLDER_RUNS})"),
        args,
    )?;
    Ok(())
}

#[cfg(test)]
mod tests;
