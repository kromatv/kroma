use super::super::*;
use super::launch;
use crate::model::Permission;
use crate::test_support::test_state;

const KEY: &str = "test.job";

fn admin(state: &SharedState) -> String {
    kroma_db::create_user(
        &state.db,
        "ana@t.dev",
        "Ana",
        "h",
        &[Permission::SettingsManage],
    )
    .unwrap()
    .id
}

fn open_notices(state: &SharedState, user: &str) -> usize {
    let conn = state.db.get().unwrap();
    db::notifications::list_notifications(&conn, user, 50, false)
        .unwrap()
        .iter()
        .filter(|n| n.resolved_at.is_none())
        .count()
}

#[test]
fn the_first_success_since_boot_resolves_a_failure_raised_before_it() {
    let state = test_state();
    let ana = admin(&state);
    notify_failure(&state, KEY, "run-0");

    settle_failure(&launch(&state, "run-1"));

    assert_eq!(open_notices(&state, &ana), 0);
}

#[test]
fn a_success_after_a_failure_resolves_its_notice() {
    let state = test_state();
    let ana = admin(&state);
    let run = launch(&state, "run-1");
    raise_failure(&run);
    let raised = open_notices(&state, &ana);

    settle_failure(&run);

    assert_eq!(raised, 1);
    assert_eq!(open_notices(&state, &ana), 0);
}

#[test]
fn a_digest_that_failed_raises_no_notice_about_itself() {
    let state = test_state();
    let ana = admin(&state);
    let digest = Launch {
        job: JobKey("notifications.digest"),
        ..launch(&state, "run-1")
    };

    raise_failure(&digest);

    assert_eq!(open_notices(&state, &ana), 0);
}

#[test]
fn a_success_after_a_success_does_not_look_for_a_notice_to_resolve() {
    let state = test_state();
    let ana = admin(&state);
    let run = launch(&state, "run-1");
    settle_failure(&run);
    notify_failure(&state, KEY, "run-0");

    settle_failure(&run);

    assert_eq!(open_notices(&state, &ana), 1);
}

#[test]
fn a_job_whose_module_the_stop_took_away_raises_no_notice() {
    let state = test_state();
    let ana = admin(&state);
    let run = Launch {
        runner: Runner::Remote(Arc::new(|_| anyhow::bail!("the module is gone"))),
        ..launch(&state, "run-1")
    };
    run.handle.interrupt();

    run_job(run);

    assert_eq!(open_notices(&state, &ana), 0);
}

#[test]
fn a_job_that_fails_by_itself_raises_a_notice() {
    let state = test_state();
    let ana = admin(&state);
    let run = Launch {
        runner: Runner::Remote(Arc::new(|_| anyhow::bail!("no such folder"))),
        ..launch(&state, "run-1")
    };

    run_job(run);

    assert_eq!(open_notices(&state, &ana), 1);
}
