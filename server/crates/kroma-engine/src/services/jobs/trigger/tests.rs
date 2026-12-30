use super::*;
use crate::db;
use crate::model::Category;
use crate::services::jobs::test_support::{
    blocked_on, finished_runs, until_cancelled, wait_idle, Gate, TEST_BUILTIN,
};
use crate::services::jobs::{JobContext, RemoteRun};
use crate::test_support;

#[test]
fn interrupt_all_on_idle_manager_is_a_noop() {
    let m = JobManager::default();
    m.interrupt_all();
    assert_eq!(m.running_count(), 0);
}

#[test]
fn two_runs_that_start_in_the_same_millisecond_have_ids_of_their_own() {
    let m = JobManager::default();
    let id = || m.next_run_id(JobKey("test.job"), 1_000);

    assert_eq!([id(), id()], ["test_job-1000-0", "test_job-1000-1"]);
}

#[tokio::test]
async fn trigger_runs_a_job_to_success_and_records_the_run() {
    let state = test_support::test_state();
    let run: RemoteRun = Arc::new(|ctx: &JobContext| {
        ctx.info("did the work");
        Ok(())
    });
    state
        .jobs
        .register_remote("test.remote.ok", Category::Maintenance, None, run);

    let run_id = state
        .jobs
        .trigger(state.clone(), JobKey("test.remote.ok"), "manual")
        .expect("triggered");
    wait_idle(&state.jobs).await;

    let runs = db::list_job_runs(&state.db, "test.remote.ok", 10).unwrap();
    assert_eq!(runs.len(), 1);
    assert_eq!(runs[0].id, run_id);
    assert_eq!(runs[0].status, "success");
    assert!(runs[0].finished_at.is_some());
    assert_eq!(state.jobs.running_count(), 0);
}

#[tokio::test]
async fn trigger_records_a_failed_run_with_its_message() {
    let state = test_support::test_state();
    let run: RemoteRun = Arc::new(|_ctx: &JobContext| Err(anyhow::anyhow!("kaput")));
    state
        .jobs
        .register_remote("test.remote.err", Category::Maintenance, None, run);

    state
        .jobs
        .trigger(state.clone(), JobKey("test.remote.err"), "manual")
        .expect("triggered");
    wait_idle(&state.jobs).await;

    let runs = db::list_job_runs(&state.db, "test.remote.err", 10).unwrap();
    assert_eq!(runs.len(), 1);
    assert_eq!(runs[0].status, "failed");
    assert!(runs[0].error.as_deref().unwrap().contains("kaput"));
}

#[tokio::test]
async fn trigger_rejects_a_second_run_while_one_is_in_flight() {
    let state = test_support::test_state();
    let gate = Arc::new(Gate::default());
    state.jobs.register_remote(
        "test.remote.slow",
        Category::Maintenance,
        None,
        blocked_on(&gate),
    );

    state
        .jobs
        .trigger(state.clone(), JobKey("test.remote.slow"), "manual")
        .expect("first run");
    let second = state
        .jobs
        .trigger(state.clone(), JobKey("test.remote.slow"), "manual");
    assert_eq!(second, Err(TriggerError::AlreadyRunning));
    gate.release();
    wait_idle(&state.jobs).await;
}

#[tokio::test]
async fn cancelling_by_key_answers_whether_there_was_a_run_to_cancel() {
    let state = test_support::test_state();
    state.jobs.register_remote(
        "test.remote.cancel",
        Category::Maintenance,
        None,
        until_cancelled(),
    );
    state
        .jobs
        .trigger(state.clone(), JobKey("test.remote.cancel"), "manual")
        .expect("triggered");

    assert!(
        state.jobs.cancel(JobKey("test.remote.cancel")),
        "the run was in flight"
    );
    wait_idle(&state.jobs).await;
    assert!(
        !state.jobs.cancel(JobKey("test.remote.cancel")),
        "and is not, once it is over"
    );

    let runs = db::list_job_runs(&state.db, "test.remote.cancel", 10).unwrap();
    assert_eq!(runs[0].status, "cancelled");
    assert_eq!(runs[0].error, None);
}

#[tokio::test]
async fn interrupt_all_ends_every_run_as_one_a_restart_cut_short() {
    let state = test_support::test_state();
    for key in ["test.remote.all.b", "test.remote.all.a"] {
        state
            .jobs
            .register_remote(key, Category::Maintenance, None, until_cancelled());
        state
            .jobs
            .trigger(state.clone(), JobKey(key), "manual")
            .expect("triggered");
    }
    assert_eq!(
        state.jobs.running_names(),
        "test.remote.all.a, test.remote.all.b"
    );

    state.jobs.interrupt_all();
    wait_idle(&state.jobs).await;

    for key in ["test.remote.all.a", "test.remote.all.b"] {
        let run = db::list_job_runs(&state.db, key, 10).unwrap().remove(0);
        assert_eq!(run.status, "cancelled");
        assert_eq!(run.error.as_deref(), Some(db::INTERRUPTED));
    }
}

#[tokio::test]
async fn a_run_that_starts_while_the_server_stops_is_cut_short_too() {
    let state = test_support::test_state();
    let key = "test.remote.late";
    state
        .jobs
        .register_remote(key, Category::Maintenance, None, until_cancelled());
    state
        .jobs
        .trigger(state.clone(), JobKey(key), "manual")
        .expect("triggered");
    state
        .jobs
        .trigger_after(state.clone(), JobKey(key), "chain")
        .expect("asked again");

    state.jobs.interrupt_all();
    let finished = finished_runs(&state, key, 2).await;
    state.jobs.interrupt_all();
    wait_idle(&state.jobs).await;

    let runs = db::list_job_runs(&state.db, key, 10).unwrap();
    assert_eq!(finished, 2);
    for run in runs {
        assert_eq!(run.status, "cancelled");
        assert_eq!(run.error.as_deref(), Some(db::INTERRUPTED));
    }
}

#[tokio::test]
async fn a_builtin_runs_through_the_same_path_as_a_module_job() {
    let state = test_support::test_state();
    let manager = Arc::new({
        let mut m = JobManager::default();
        m.register(&TEST_BUILTIN);
        m
    });

    let run_id = manager
        .trigger(state.clone(), JobKey("test.job"), "manual")
        .expect("triggered");
    wait_idle(&manager).await;

    let runs = db::list_job_runs(&state.db, "test.job", 10).unwrap();
    assert_eq!(runs.len(), 1);
    assert_eq!(runs[0].id, run_id);
    assert_eq!(runs[0].status, "success");
}

#[tokio::test]
async fn a_run_whose_ledger_refuses_every_write_still_releases_its_slot() {
    let state = test_support::test_state();
    state.db.execute("DROP TABLE job_runs", []).unwrap();
    let run: RemoteRun = Arc::new(|_ctx: &JobContext| Ok(()));
    state
        .jobs
        .register_remote("test.remote.noledger", Category::Maintenance, None, run);

    state
        .jobs
        .trigger(state.clone(), JobKey("test.remote.noledger"), "manual")
        .expect("triggered");
    wait_idle(&state.jobs).await;
    assert_eq!(state.jobs.running_count(), 0);
}

#[test]
fn trigger_unknown_job_is_rejected() {
    let state = test_support::test_state();
    assert_eq!(
        state
            .jobs
            .trigger(state.clone(), JobKey("does.not.exist"), "manual"),
        Err(TriggerError::Unknown)
    );
}

#[tokio::test]
async fn requests_that_arrive_during_a_run_get_one_more_run_after_it() {
    let state = test_support::test_state();
    let gate = Arc::new(Gate::default());
    let key = "test.remote.again";
    state
        .jobs
        .register_remote(key, Category::Maintenance, None, blocked_on(&gate));
    state
        .jobs
        .trigger(state.clone(), JobKey(key), "manual")
        .expect("triggered");

    let first = state.jobs.trigger_after(state.clone(), JobKey(key), "edit");
    let second = state.jobs.trigger_after(state.clone(), JobKey(key), "edit");
    gate.release();

    assert!(first.is_ok() && second.is_ok());
    assert_eq!(finished_runs(&state, key, 2).await, 2);
    wait_idle(&state.jobs).await;
    assert_eq!(db::list_job_runs(&state.db, key, 10).unwrap().len(), 2);
}

#[tokio::test]
async fn a_request_for_an_idle_job_runs_it_once() {
    let state = test_support::test_state();
    let key = "test.remote.once";
    let run: RemoteRun = Arc::new(|_ctx: &JobContext| Ok(()));
    state
        .jobs
        .register_remote(key, Category::Maintenance, None, run);

    state
        .jobs
        .trigger_after(state.clone(), JobKey(key), "edit")
        .unwrap();

    assert_eq!(finished_runs(&state, key, 1).await, 1);
    wait_idle(&state.jobs).await;
    assert_eq!(db::list_job_runs(&state.db, key, 10).unwrap().len(), 1);
}

#[test]
fn a_request_for_a_job_nobody_registered_is_refused_and_asks_for_no_later_run() {
    let state = test_support::test_state();

    let asked = state
        .jobs
        .trigger_after(state.clone(), JobKey("does.not.exist"), "edit");

    assert_eq!(asked, Err(TriggerError::Unknown));
    assert!(state.jobs.asked_again().is_empty());
}
