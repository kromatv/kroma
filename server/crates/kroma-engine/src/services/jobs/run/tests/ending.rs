use std::sync::Arc;

use super::super::*;
use super::launch;
use crate::model::{Category, JobLog};
use crate::services::jobs::test_support::{blocked_on, wait_idle, Gate};
use crate::services::jobs::RemoteRun;
use crate::test_support::test_state;

const KEY: &str = "test.job";

fn success() -> Outcome {
    Outcome {
        status: "success",
        error: None,
        finished_ms: 2_000,
    }
}

fn messages(logs: Vec<JobLog>) -> Vec<String> {
    logs.into_iter().map(|l| l.message).collect()
}

fn runs_kept(state: &SharedState) -> usize {
    db::list_job_runs(&state.db, KEY, 1_000).unwrap().len()
}

fn seed_runs(state: &SharedState, prefix: &str, count: usize) {
    for n in 0..count {
        db::insert_job_run(&state.db, &format!("{prefix}-{n}"), KEY, "manual", 0).unwrap();
    }
}

async fn first_lines(state: &SharedState, run_id: &str) -> Vec<String> {
    for _ in 0..300 {
        let lines = messages(state.jobs.run_logs(&state.db, run_id).unwrap());
        if !lines.is_empty() {
            return lines;
        }
        tokio::time::sleep(std::time::Duration::from_millis(10)).await;
    }
    panic!("the run logged nothing within the timeout");
}

#[test]
fn the_lines_a_run_logged_land_with_its_end_in_order() {
    let state = test_state();
    let run = launch(&state, "run-1");
    for message in ["one", "two", "three"] {
        run.handle.log(&state, "info", message.into());
    }

    close_run(&run, &success());

    let logs = db::list_job_logs(&state.db, "run-1", 10).unwrap();
    assert_eq!(messages(logs), ["one", "two", "three"]);
    assert_eq!(
        db::last_job_run(&state.db, KEY).unwrap().unwrap().status,
        "success"
    );
}

#[tokio::test]
async fn a_running_run_reads_back_its_lines_before_they_are_written() {
    let state = test_state();
    let gate = Arc::new(Gate::default());
    let blocked = blocked_on(&gate);
    let run: RemoteRun = Arc::new(move |ctx: &JobContext| {
        ctx.info("started");
        blocked(ctx)
    });
    state
        .jobs
        .register_remote("test.remote.logs", Category::Maintenance, None, run);

    let run_id = state
        .jobs
        .trigger(state.clone(), JobKey("test.remote.logs"), "manual")
        .unwrap();
    let while_running = first_lines(&state, &run_id).await;
    let written_while_running = db::list_job_logs(&state.db, &run_id, 10).unwrap().len();
    gate.release();
    wait_idle(&state.jobs).await;

    assert_eq!(while_running, ["started"]);
    assert_eq!(written_while_running, 0);
    let after = messages(state.jobs.run_logs(&state.db, &run_id).unwrap());
    assert_eq!(after, ["started"]);
}

#[test]
fn the_first_end_prunes_to_the_bound_and_the_next_within_the_hour_does_not() {
    let state = test_state();
    seed_runs(&state, "old", RUNS_KEPT + 2);
    close_run(&launch(&state, "run-1"), &success());
    let after_the_first = runs_kept(&state);
    seed_runs(&state, "new", 2);

    close_run(&launch(&state, "run-2"), &success());

    assert_eq!(after_the_first, RUNS_KEPT);
    assert_eq!(runs_kept(&state), RUNS_KEPT + 3);
}
