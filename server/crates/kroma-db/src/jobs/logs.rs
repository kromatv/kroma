use super::{in_transaction, params, Connection, Pool, Result};

use kroma_domain::JobLog;

#[cfg(test)]
mod tests;

/// What a running run has not written yet: its newest progress, when it moved,
/// and the lines it logged since, oldest first.
#[derive(Clone, Copy, Default)]
pub struct RunJournal<'a> {
    pub progress: Option<(i64, i64)>,
    pub logs: &'a [JobLog],
}

impl RunJournal<'_> {
    pub fn is_empty(&self) -> bool {
        self.progress.is_none() && self.logs.is_empty()
    }
}

/// Writes a run's journal in one transaction.
pub fn write_run_journal(pool: &Pool, run_id: &str, journal: &RunJournal<'_>) -> Result<()> {
    in_transaction(pool, |conn| journal_in(conn, run_id, journal))
}

pub(super) fn journal_in(conn: &Connection, run_id: &str, journal: &RunJournal<'_>) -> Result<()> {
    if let Some((done, total)) = journal.progress {
        conn.execute(
            "UPDATE job_runs SET progress_done=?2, progress_total=?3 WHERE id=?1",
            params![run_id, done, total],
        )?;
    }
    let mut insert = conn.prepare_cached(
        "INSERT INTO job_logs (run_id, ts, level, message) VALUES (?1, ?2, ?3, ?4)",
    )?;
    for line in journal.logs {
        insert.execute(params![run_id, line.ts, line.level, line.message])?;
    }
    Ok(())
}

const ORPHAN_LOGS: &str = "DELETE FROM job_logs WHERE run_id NOT IN (SELECT id FROM job_runs)";

/// Drop the logs of runs that have no row, which only a run whose start and
/// finish both failed to land leaves behind. A whole-table pass: run it once,
/// at startup.
pub fn drop_orphan_job_logs(pool: &Pool) -> Result<usize> {
    Ok(pool.get()?.execute(ORPHAN_LOGS, [])?)
}

/// The last `limit` lines, in chronological order.
pub fn list_job_logs(pool: &Pool, run_id: &str, limit: usize) -> Result<Vec<JobLog>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT ts, level, message FROM job_logs WHERE run_id=?1 ORDER BY rowid DESC LIMIT ?2",
    )?;
    let rows = stmt.query_map(params![run_id, limit as i64], |r| {
        Ok(JobLog {
            ts: r.get(0)?,
            level: r.get(1)?,
            message: r.get(2)?,
        })
    })?;
    let mut logs = rows.collect::<rusqlite::Result<Vec<_>>>()?;
    logs.reverse();
    Ok(logs)
}
