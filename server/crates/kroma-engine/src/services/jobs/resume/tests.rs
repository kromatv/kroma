use super::*;
use crate::db;
use crate::state::SharedState;
use crate::test_support;

fn cut_short(state: &SharedState, keys: &[&str]) {
    for (n, key) in keys.iter().enumerate() {
        db::insert_job_run(&state.db, &format!("run-{n}"), key, "chain", 10).unwrap();
    }
    db::reconcile_running_runs(&state.db).unwrap();
}

#[test]
fn only_the_pipeline_stages_a_restart_cut_short_are_taken_up_again() {
    let state = test_support::test_state();
    cut_short(&state, &["pipeline.markers", "cache.cleanup", "gone.job"]);

    let stages = state.jobs.cut_short_stages(&state.db);

    assert_eq!(stages, [JobKey("pipeline.markers")]);
}

#[tokio::test(start_paused = true)]
async fn a_cut_short_stage_starts_again_once_the_server_has_settled() {
    let state = test_support::test_state();
    cut_short(&state, &["pipeline.markers"]);
    let mut events = state.events.subscribe();

    state.jobs.clone().resume_interrupted(state.clone());
    tokio::time::advance(SETTLE / 2).await;
    tokio::task::yield_now().await;
    let early = events.try_recv().is_err();
    tokio::time::advance(SETTLE).await;
    tokio::task::yield_now().await;
    let started = events.try_recv().expect("the stage started");

    assert!(early, "nothing starts while the server settles");
    let payload = started.payload_unrouted();
    assert!(payload.contains("job.started"), "{payload}");
    assert!(payload.contains("pipeline.markers"), "{payload}");
}

#[tokio::test]
async fn a_start_after_a_clean_stop_leaves_nothing_waiting() {
    let state = test_support::test_state();
    let waiting = || tokio::runtime::Handle::current().metrics().num_alive_tasks();
    let before = waiting();

    state.jobs.clone().resume_interrupted(state.clone());

    assert_eq!(waiting(), before);
}
