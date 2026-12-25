use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::Arc;

use tracing::{info, warn};

use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{
    Audience, JobFailedData, NotificationEvent, NotificationSpec, NotificationSubject, Permission,
};
use crate::state::SharedState;

use super::{now_ms, JobContext, JobKey, JobManager, RunHandle, Runner, Trigger, RUNS_KEPT};

#[cfg(test)]
mod tests;

pub(super) struct Launch {
    pub(super) manager: Arc<JobManager>,
    pub(super) state: SharedState,
    pub(super) runner: Runner,
    pub(super) handle: Arc<RunHandle>,
    pub(super) job: JobKey,
    pub(super) trigger: &'static str,
    pub(super) started_ms: i64,
}

struct Outcome {
    status: &'static str,
    error: Option<String>,
    finished_ms: i64,
}

pub(super) fn run_job(launch: Launch) {
    record_start(&launch);
    let ctx = JobContext::new(launch.state.clone(), launch.handle.clone());
    let result = kroma_perf::job(launch.job.as_str(), || {
        catch_unwind(AssertUnwindSafe(|| match &launch.runner {
            Runner::Local(f) => f(&ctx),
            Runner::Remote(f) => f(&ctx),
        }))
    });
    let (status, error) = classify_result(result, &launch.handle);
    let outcome = Outcome {
        status,
        error,
        finished_ms: now_ms(),
    };
    close_run(&launch, &outcome);
    launch.manager.running.write().unwrap().remove(&launch.job);
    launch.manager.run_again(&launch.state, launch.job);
    announce(&launch, &outcome);
    let key = launch.job.as_str();
    chain_after(&launch.manager, &launch.state, launch.job, key, status);
}

fn record_start(launch: &Launch) {
    let (pool, key, run_id) = (&launch.state.db, launch.job.as_str(), &launch.handle.run_id);
    let recorded = db::retry_busy(&db::BUSY_RETRY_MS, || {
        db::insert_job_run(pool, run_id, key, launch.trigger, launch.started_ms)
    });
    if let Err(e) = recorded {
        warn!(job = key, run = %run_id, error = %e, "failed to record job run start");
    }
    info!(job = key, run = %run_id, trigger = launch.trigger, "job started");
}

fn close_run(launch: &Launch, outcome: &Outcome) {
    if let ("failed", Some(message)) = (outcome.status, outcome.error.as_deref()) {
        launch
            .handle
            .append(&launch.state, "error", message.to_string());
    }
    let since_boot = &launch.manager.since_boot;
    let keep = since_boot
        .prune_due(launch.job, outcome.finished_ms)
        .then_some(RUNS_KEPT);
    let end = run_end(launch, outcome, keep);
    let (key, run_id) = (end.start.key, end.start.id);
    let ended = launch
        .handle
        .journal
        .close(|journal| finalize_run(&launch.state.db, &db::RunEnd { journal, ..end }));
    if !ended {
        warn!(job = key, run = %run_id, "gave up recording job finish; run may show as running until restart");
    } else if keep.is_some() {
        since_boot.pruned(launch.job, outcome.finished_ms);
    }
}

fn run_end<'a>(launch: &'a Launch, outcome: &'a Outcome, keep: Option<usize>) -> db::RunEnd<'a> {
    let start = db::RunStart {
        id: &launch.handle.run_id,
        key: launch.job.as_str(),
        trigger: launch.trigger,
        started_ms: launch.started_ms,
    };
    db::RunEnd {
        error: outcome.error.as_deref(),
        keep,
        ..db::RunEnd::new(start, outcome.status, outcome.finished_ms)
    }
}

fn announce(launch: &Launch, outcome: &Outcome) {
    let (key, run_id) = (launch.job.as_str(), &launch.handle.run_id);
    match outcome.status {
        "failed" => {
            warn!(job = key, run = %run_id, error = outcome.error.as_deref().unwrap_or(""), "job failed")
        }
        other => info!(job = key, run = %run_id, status = other, "job finished"),
    }
    launch.state.events.publish(ServerEvent::JobFinished {
        key: key.to_string(),
        run_id: run_id.clone(),
        status: outcome.status.to_string(),
    });
    match outcome.status {
        "failed" => raise_failure(launch),
        "success" => settle_failure(launch),
        _ => {}
    }
}

fn raise_failure(launch: &Launch) {
    let (key, run_id) = (launch.job.as_str(), &launch.handle.run_id);
    let notified = key != "notifications.digest" && !already_failing(&launch.state.db, key, run_id);
    if notified {
        notify_failure(&launch.state, key, run_id);
    }
    launch.manager.since_boot.failed(launch.job);
}

fn notify_failure(state: &SharedState, key: &str, run_id: &str) {
    let spec = NotificationSpec::new(
        NotificationEvent::SystemJobFailed,
        "notifications.system.job.failed.title",
        "notifications.system.job.failed.body",
    )
    .param_key("job", format!("jobs.{key}.name"))
    .subject(NotificationSubject::job(key))
    .data(&JobFailedData {
        job: key.to_string(),
        run_id: run_id.to_string(),
    })
    .link("/admin/jobs");
    crate::services::notify::emit(
        state,
        &Audience::permission(Permission::SettingsManage),
        &spec,
    );
}

fn settle_failure(launch: &Launch) {
    let since_boot = &launch.manager.since_boot;
    if since_boot.may_be_failing(launch.job) {
        crate::services::notify::resolve(
            &launch.state,
            &NotificationSubject::job(launch.job.as_str()),
            NotificationEvent::SystemJobFailed,
            None,
        );
    }
    since_boot.succeeded(launch.job);
}

fn classify_result(
    result: std::thread::Result<anyhow::Result<()>>,
    handle: &RunHandle,
) -> (&'static str, Option<String>) {
    match result {
        Ok(Ok(())) if handle.is_interrupted() => ("cancelled", Some(db::INTERRUPTED.to_string())),
        Ok(Ok(())) if handle.is_cancelled() => ("cancelled", None),
        Ok(Ok(())) => ("success", None),
        Ok(Err(e)) => ("failed", Some(format!("{e:#}"))),
        // `panic.as_ref()` yields the inner `dyn Any` payload; `&panic` would
        // unsize the Box itself and the downcast would always fail.
        Err(panic) => ("failed", Some(panic_message(panic.as_ref()))),
    }
}

const FINISH_RETRY_DELAYS_MS: [u64; 8] = [250, 500, 1_000, 2_000, 5_000, 10_000, 20_000, 30_000];

fn finalize_run(pool: &db::Pool, end: &db::RunEnd<'_>) -> bool {
    let start = &end.start;
    let mut delays = FINISH_RETRY_DELAYS_MS.iter();
    loop {
        match db::end_job_run(pool, end) {
            Ok(()) => return true,
            Err(e) => {
                let Some(&delay) = delays.next().filter(|_| db::is_busy(&e)) else {
                    warn!(job = start.key, run = %start.id, error = %e, "failed to record job run finish");
                    return false;
                };
                warn!(job = start.key, run = %start.id, error = %e, "failed to record job run finish; retrying");
                std::thread::sleep(std::time::Duration::from_millis(delay));
            }
        }
    }
}

fn already_failing(pool: &db::Pool, key: &str, run_id: &str) -> bool {
    db::previous_run_failed(pool, key, run_id).unwrap_or_default()
}

// A failed or cancelled upstream must not start its dependents: they consume its
// outputs, and a cancel must not kick off more work.
fn chain_after(
    manager: &Arc<JobManager>,
    state: &SharedState,
    job: JobKey,
    key: &'static str,
    status: &str,
) {
    if status != "success" {
        return;
    }
    for next in manager.jobs_for_trigger(Trigger::AfterJob(job)) {
        if let Err(e) = manager.trigger_after(state.clone(), next, "chain") {
            warn!(job = key, next = %next, error = ?e, "chained job did not start");
        }
    }
}

fn panic_message(panic: &(dyn std::any::Any + Send)) -> String {
    if let Some(s) = panic.downcast_ref::<&str>() {
        format!("panicked: {s}")
    } else if let Some(s) = panic.downcast_ref::<String>() {
        format!("panicked: {s}")
    } else {
        "panicked".to_string()
    }
}
