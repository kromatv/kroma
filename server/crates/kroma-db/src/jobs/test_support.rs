use kroma_domain::{JobLog, JobRun};

use super::{
    insert_job_run, list_job_logs, params, row_to_run, write_run_journal, Pool, RunEnd, RunJournal,
    RunStart, RUN_COLS,
};
use crate::testing::TempPool;

pub(super) fn pool() -> TempPool {
    crate::testing::temp_pool("jobs")
}

pub(super) fn line(ts: i64, message: &str) -> JobLog {
    JobLog {
        ts,
        level: "info".into(),
        message: message.into(),
    }
}

pub(super) fn insert_job_log(p: &Pool, run_id: &str, ts: i64, message: &str) {
    let logs = [line(ts, message)];
    let journal = RunJournal {
        progress: None,
        logs: &logs,
    };
    write_run_journal(p, run_id, &journal).unwrap();
}

pub(super) fn start(id: &str) -> RunStart<'_> {
    RunStart {
        id,
        key: "cache.cleanup",
        trigger: "manual",
        started_ms: 1,
    }
}

pub(super) fn ended<'a>(
    start: RunStart<'a>,
    journal: RunJournal<'a>,
    keep: Option<usize>,
) -> RunEnd<'a> {
    RunEnd {
        journal,
        keep,
        ..RunEnd::new(start, "success", 2)
    }
}

pub(super) fn last_one(p: &Pool, id: &str) -> JobRun {
    let conn = p.get().unwrap();
    conn.query_row(
        &format!("SELECT {RUN_COLS} FROM job_runs WHERE id=?1"),
        params![id],
        row_to_run,
    )
    .unwrap()
}

pub(super) fn logged_runs(p: &Pool) -> Vec<String> {
    let conn = p.get().unwrap();
    let mut stmt = conn
        .prepare("SELECT DISTINCT run_id FROM job_logs ORDER BY run_id")
        .unwrap();
    let rows = stmt.query_map([], |r| r.get(0)).unwrap();
    rows.collect::<rusqlite::Result<Vec<String>>>().unwrap()
}

pub(super) fn run_with_a_log(p: &Pool, id: &str, key: &str, started_ms: i64) {
    insert_job_run(p, id, key, "schedule", started_ms).unwrap();
    insert_job_log(p, id, started_ms, "started");
}

pub(super) fn messages(p: &Pool, run_id: &str) -> Vec<String> {
    list_job_logs(p, run_id, 50)
        .unwrap()
        .into_iter()
        .map(|l| l.message)
        .collect()
}
