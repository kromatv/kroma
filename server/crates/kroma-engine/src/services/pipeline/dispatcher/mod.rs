//! The stage driver. One call to [`run`] does a whole stage-drain: reconcile the
//! ledger against the current catalog, then claim -> process -> record in
//! batches until the queue is empty or the run is cancelled.
//!
//! Runs on the job's blocking thread and owns every `pipeline_tasks` write
//! (batched into one transaction), so workers never contend on SQLite's single writer.

pub(crate) mod hold;
mod progress;
mod workers;

#[cfg(test)]
mod test_support;
#[cfg(test)]
mod tests;

use std::thread;
use std::time::{Duration, Instant};

use anyhow::Result;

use crate::db;
use crate::services::jobs::{now_ms, JobContext};

use super::stage::Stage;

use progress::{emit_stats, fmt_dur, Progress};
use workers::process_batch;

// Small enough that a cancel is observed promptly; large enough that the
// per-batch DB round-trips are negligible next to the ffmpeg/TMDB work.
const BATCH: usize = 32;
const PAUSE_POLL_S: u64 = 4;

/// Drain one stage to completion (or cancellation).
pub fn run(stage: &Stage, ctx: &JobContext) -> Result<()> {
    let pool = &ctx.state.db;
    let started = Instant::now();
    let say = |what: String| ctx.info(format!("{}: {what}", stage.short));

    reclaim_stranded(stage, ctx);
    let total = reconcile(stage, ctx)?;
    if total == 0 {
        say("nothing to do (already up to date)".into());
        return Ok(());
    }
    say(format!("draining {total} pending task(s)…"));

    let drained = drain_loop(stage, ctx, total);

    // A mid-batch cancel or an aborted loop can leave tasks claimed but
    // unprocessed; reset them to `pending` here regardless of how the loop exited.
    if let Err(e) = db::pipeline::reset_running(pool, Some(stage.short)) {
        ctx.warn(format!(
            "{}: failed to reset leftover running tasks: {e:#}",
            stage.short
        ));
    }
    emit_stats(stage, ctx); // final authoritative push
    drained?;
    let (_pending, _running, done, failed, _blocked) = db::pipeline::counts(pool, stage.short)?;
    say(format!(
        "finished in {} - {done} done, {failed} failed",
        fmt_dur(started.elapsed()),
    ));
    Ok(())
}

// Any `running` row here was stranded by an earlier drain that died mid-batch;
// `reconcile` deliberately never touches those, so this must.
fn reclaim_stranded(stage: &Stage, ctx: &JobContext) {
    match db::pipeline::reset_running(&ctx.state.db, Some(stage.short)) {
        Ok(0) => {}
        Ok(n) => ctx.warn(format!(
            "{}: re-queued {n} task(s) left running by an interrupted earlier drain",
            stage.short
        )),
        Err(e) => ctx.warn(format!(
            "{}: failed to reclaim stranded tasks: {e:#}",
            stage.short
        )),
    }
}

// Brings the ledger in line with the subjects in scope and returns the pending
// count, the drain's progress denominator; enqueues arriving mid-run just extend
// it (progress is clamped to 100%).
fn reconcile(stage: &Stage, ctx: &JobContext) -> Result<usize> {
    let pool = &ctx.state.db;
    let started = Instant::now();
    let subjects = (stage.enumerate)(&ctx.state)?;
    db::pipeline::reconcile(pool, stage.short, stage.subject_kind, &subjects, now_ms())?;
    ctx.info(format!(
        "{}: {} subject(s) in scope (scanned in {})",
        stage.short,
        subjects.len(),
        fmt_dur(started.elapsed()),
    ));
    pending_count(pool, stage.short)
}

// The claim -> process -> record loop of `run`. Split out so the caller can
// guarantee cleanup on every exit path, including a `?` on a DB error here.
fn drain_loop(stage: &Stage, ctx: &JobContext, total: usize) -> Result<()> {
    let pool = &ctx.state.db;
    let mut progress = Progress::of(stage, ctx, total);
    loop {
        if ctx.cancelled() {
            progress.log_cancelled();
            break;
        }
        if !wait_for_the_admin(stage, ctx) {
            break;
        }
        let batch = db::pipeline::claim_batch(pool, stage.short, BATCH, now_ms())?;
        if batch.is_empty() {
            break;
        }
        let results = process_batch(stage, ctx, &batch);
        db::retry_busy(&db::BUSY_RETRY_MS, || {
            db::pipeline::finish_batch(pool, stage.short, &results, now_ms())
        })?;
        progress.record(&results);
    }
    Ok(())
}

// Parks the whole drain BEFORE it claims while the admin holds the pipeline, so
// a paused pipeline holds nothing `running` (in-flight batches also yield per
// item). `false` when the run was cancelled meanwhile.
fn wait_for_the_admin(stage: &Stage, ctx: &JobContext) -> bool {
    if !ctx.state.jobs.pipeline_paused() {
        return true;
    }
    ctx.info(format!("{}: paused (pipeline held by admin)", stage.short));
    while ctx.state.jobs.pipeline_paused() && !ctx.cancelled() {
        thread::sleep(Duration::from_secs(PAUSE_POLL_S));
    }
    if ctx.cancelled() {
        ctx.info(format!("{}: cancelled while paused", stage.short));
        return false;
    }
    ctx.info(format!("{}: resumed", stage.short));
    true
}

// Pending + still-running tasks after reconcile = the drain's denominator.
fn pending_count(pool: &db::Pool, stage: &str) -> Result<usize> {
    let (pending, running, ..) = db::pipeline::counts(pool, stage)?;
    Ok((pending + running).max(0) as usize)
}
