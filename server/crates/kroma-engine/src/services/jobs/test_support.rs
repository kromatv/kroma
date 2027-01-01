use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use crate::db::testing::TempPool;
use crate::model::{Category, JobInfo};
use crate::state::SharedState;

use super::{Builtin, JobContext, JobKey, JobManager, RemoteRun, Trigger};

const POLL: Duration = Duration::from_millis(5);

pub(super) fn test_pool() -> TempPool {
    crate::db::testing::temp_pool("jobs-test")
}

/// What the run of [`JobContext::for_test`] logged, each line after its level.
pub(crate) fn run_log(state: &SharedState) -> Vec<String> {
    crate::db::list_job_logs(&state.db, "test-run", 50)
        .unwrap()
        .into_iter()
        .map(|log| format!("{}: {}", log.level, log.message))
        .collect()
}

pub(super) fn noop_run(_ctx: &JobContext) -> anyhow::Result<()> {
    Ok(())
}

pub(super) static TEST_BUILTIN: Builtin = Builtin {
    key: JobKey("test.job"),
    category: Category::Maintenance,
    schedule: Some("0 4 * * *"),
    triggers: &[Trigger::LibraryChange],
    run: noop_run,
};

pub(super) fn until_cancelled() -> RemoteRun {
    Arc::new(|ctx: &JobContext| {
        poll_until(|| ctx.cancelled());
        Ok(())
    })
}

pub(super) fn publishing_progress(done: usize, total: usize) -> RemoteRun {
    Arc::new(move |ctx: &JobContext| {
        ctx.progress(done, total);
        poll_until(|| ctx.cancelled());
        Ok(())
    })
}

#[derive(Default)]
pub(super) struct Gate(AtomicBool);

impl Gate {
    pub(super) fn release(&self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

pub(super) fn blocked_on(gate: &Arc<Gate>) -> RemoteRun {
    let gate = gate.clone();
    Arc::new(move |_ctx: &JobContext| {
        poll_until(|| gate.0.load(Ordering::Relaxed));
        Ok(())
    })
}

fn poll_until(ready: impl Fn() -> bool) {
    while !ready() {
        std::thread::sleep(POLL);
    }
}

async fn looked_for<T>(look: impl Fn() -> Option<T>) -> Option<T> {
    for _ in 0..300 {
        if let Some(found) = look() {
            return Some(found);
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    None
}

pub(crate) async fn wait_idle(mgr: &Arc<JobManager>) {
    looked_for(|| (mgr.running_count() == 0).then_some(()))
        .await
        .expect("job run did not finish within the timeout");
}

pub(super) async fn listed_once(
    state: &SharedState,
    ready: impl Fn(&JobInfo) -> bool,
) -> Option<JobInfo> {
    looked_for(|| state.jobs.list(state).into_iter().find(&ready)).await
}

pub(crate) async fn finished_runs(state: &SharedState, key: &str, wanted: usize) -> usize {
    let enough = || {
        let runs = crate::db::list_job_runs(&state.db, key, 10).unwrap();
        let finished = runs.iter().filter(|run| run.finished_at.is_some()).count();
        (finished >= wanted).then_some(finished)
    };
    looked_for(enough).await.unwrap_or(0)
}
