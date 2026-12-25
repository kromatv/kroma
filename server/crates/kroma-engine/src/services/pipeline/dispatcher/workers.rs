use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::atomic::AtomicBool;
use std::time::Instant;

use anyhow::anyhow;
use kroma_media::machine;

use crate::db::pipeline::TaskResult;
use crate::infra::workers::share_out;
use crate::services::jobs::JobContext;

use super::super::stage::Stage;
use super::hold::wait_while_held;

// Returns one `TaskResult` per task actually processed; a cancel mid-batch may
// leave some unprocessed, and those stay `running` until the caller resets them.
pub(super) fn process_batch(
    stage: &Stage,
    ctx: &JobContext,
    batch: &[(String, String)],
) -> Vec<TaskResult> {
    let paused = AtomicBool::new(false);
    let results = share_out(
        batch,
        workers(stage.concurrency, machine::cores()),
        |(id, _)| {
            wait_while_held(ctx, &paused, stage.pause_for_playback);
            (!ctx.cancelled()).then(|| process(stage, ctx, id))
        },
    );
    results.into_iter().flatten().collect()
}

// A stage tuned on a dev machine (metadata: 8, probe: 4) must not oversubscribe
// a 2-core NAS.
fn workers(asked: usize, cores: usize) -> usize {
    asked.min(cores * 2)
}

// A panic is recorded like a returned Err: one bad file must not unwind past
// `finish_batch` and wedge the whole claimed batch as `running`.
fn process(stage: &Stage, ctx: &JobContext, id: &str) -> TaskResult {
    let started = Instant::now();
    let outcome = catch_unwind(AssertUnwindSafe(|| (stage.process)(ctx, id)))
        .unwrap_or_else(|_| Err(anyhow!("panicked during processing")));
    TaskResult {
        id: id.to_string(),
        error: outcome.err().map(|e| format!("{e:#}")),
        duration_ms: started.elapsed().as_millis() as i64,
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::Ordering;
    use std::time::Duration;

    use super::*;
    use crate::services::pipeline::dispatcher::test_support::log_lines;
    use crate::services::pipeline::dispatcher::test_support::{
        process_fail, process_in_a_scope, process_ok, process_panic, test_stage,
    };
    use crate::test_support;

    #[test]
    fn process_batch_records_one_ok_result_per_task() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state);
        let batch: Vec<(String, String)> = (0..3)
            .map(|i| (format!("f{i}"), "sig".to_string()))
            .collect();
        let results = process_batch(&test_stage(process_ok), &ctx, &batch);
        // One result per claimed subject, each recorded done (no error).
        assert_eq!(results.len(), 3);
        assert!(results.iter().all(|r| r.error.is_none()));
        let ids: std::collections::HashSet<_> = results.iter().map(|r| r.id.clone()).collect();
        assert_eq!(
            ids,
            ["f0", "f1", "f2"].iter().map(|s| s.to_string()).collect()
        );
    }

    #[test]
    fn a_batch_counts_toward_the_job_that_drains_it() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state);
        let batch: Vec<(String, String)> = (0..3)
            .map(|i| (format!("f{i}"), "sig".to_string()))
            .collect();

        let results = kroma_perf::job("pipeline.teststage", || {
            process_batch(&test_stage(process_in_a_scope), &ctx, &batch)
        });

        let errors: Vec<_> = results.iter().filter_map(|r| r.error.clone()).collect();
        assert_eq!(errors, Vec::<String>::new());
    }

    #[test]
    fn process_batch_surfaces_error_and_caught_panic() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state);

        // A returned Err is recorded with its message.
        let failed = process_batch(
            &test_stage(process_fail),
            &ctx,
            &[("f1".into(), "s".into())],
        );
        assert_eq!(failed.len(), 1);
        assert!(failed[0].error.as_deref().unwrap().contains("boom: f1"));

        // A panic in `process` is caught and recorded like an Err, never unwinding
        // out of the scoped worker (silence the panic hook so the caught panic
        // doesn't spam the test output).
        let prev = std::panic::take_hook();
        std::panic::set_hook(Box::new(|_| {}));
        let panicked = process_batch(
            &test_stage(process_panic),
            &ctx,
            &[("f2".into(), "s".into())],
        );
        std::panic::set_hook(prev);
        assert_eq!(panicked.len(), 1);
        assert_eq!(
            panicked[0].error.as_deref(),
            Some("panicked during processing")
        );
    }

    #[test]
    fn a_small_machine_runs_no_more_than_two_tasks_a_core() {
        assert_eq!(
            [(1, 2), (4, 2), (8, 2)].map(|(asked, cores)| workers(asked, cores)),
            [1, 4, 4]
        );
    }

    #[test]
    fn a_worker_that_parked_says_so_once_the_hold_lifts() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state.clone());
        let mut rx = state.events.subscribe();
        let paused = AtomicBool::new(true);
        wait_while_held(&ctx, &paused, false);
        assert!(!paused.load(Ordering::Relaxed));
        assert_eq!(log_lines(&mut rx), vec!["resuming".to_string()]);
    }

    #[test]
    fn a_worker_parked_by_the_admin_hold_gives_up_when_the_run_is_cancelled() {
        use crate::services::jobs::RunHandle;
        let state = test_support::test_state();
        let handle = std::sync::Arc::new(RunHandle::new("r".into(), "k".into()));
        let ctx = JobContext::from_handle(state.clone(), handle.clone());
        let mut rx = state.events.subscribe();
        state.jobs.set_pipeline_paused(true);

        let cancel_after = std::sync::Arc::clone(&handle);
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(200));
            cancel_after.request_cancel();
        });

        let batch = [("f0".to_string(), "sig".to_string())];

        let results = process_batch(&test_stage(process_ok), &ctx, &batch);

        assert!(results.is_empty(), "the held task was never started");
        assert_eq!(
            log_lines(&mut rx),
            vec!["paused (pipeline held by admin)".to_string()]
        );
    }
}
