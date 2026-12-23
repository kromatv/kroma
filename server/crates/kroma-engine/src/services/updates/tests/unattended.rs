use super::*;

fn left_at(state: &SharedState, phase: &str) {
    let op = json!({
        "id": "left", "target": target(), "phase": phase,
        "message": null, "requestedAt": "2026-10-29T12:00:00Z", "automatic": true,
    });
    state
        .settings
        .set_internal(&state.db, OPERATION_KEY, op)
        .unwrap();
}

fn phase_and_message(state: &SharedState) -> (String, Option<String>) {
    let op = status(state).operation.unwrap();
    (op.phase, op.message)
}

fn offered_to(state: &SharedState) -> bool {
    install_automatically(state).unwrap().is_some()
}

#[test]
fn an_update_already_on_its_way_is_not_started_again() {
    let state = updater();
    enable_automatic(&state);
    check(&state).unwrap();

    let (first, second) = (offered_to(&state), offered_to(&state));

    assert!(first);
    assert!(!second);
}

#[test]
fn an_update_put_off_while_someone_watched_is_tried_again() {
    let state = updater();
    enable_automatic(&state);
    check(&state).unwrap();
    left_at(&state, "deferred");

    assert!(offered_to(&state));
}

#[test]
fn nothing_is_installed_unattended_while_the_updater_is_offline_or_no_build_is_known() {
    let offline = updater();
    enable_automatic(&offline);
    check(&offline).unwrap();
    heartbeat(&offline, "docker", 3600);
    let unchecked = updater();
    enable_automatic(&unchecked);

    assert!(!offered_to(&offline));
    assert!(!offered_to(&unchecked));
}

#[test]
fn an_update_the_host_took_or_that_ended_is_left_as_it_is_by_a_restart() {
    for phase in ["installing", "complete", "failed", "deferred"] {
        let state = updater();
        left_at(&state, phase);

        recover(&state).unwrap();

        assert_eq!(phase_and_message(&state), (phase.to_string(), None));
    }
}

#[test]
fn a_server_that_installs_its_own_package_says_what_a_restart_interrupted() {
    let interrupted = |phase: &str| {
        let state = test_state();
        left_at(&state, phase);
        recover(&state).unwrap();
        phase_and_message(&state)
    };

    let (restarted, prepared) = (interrupted("restarting"), interrupted("backing_up"));

    assert_eq!(
        (restarted.0.as_str(), prepared.0.as_str()),
        ("failed", "failed")
    );
    assert!(restarted.1.unwrap().contains("previous build"));
    assert!(prepared.1.unwrap().contains("before the update was ready"));
}
