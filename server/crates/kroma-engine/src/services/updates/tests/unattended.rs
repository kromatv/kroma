use super::*;

fn left_at(state: &SharedState, phase: &str) {
    left_for(state, phase, &target());
}

fn left_for(state: &SharedState, phase: &str, target: &Target) {
    let op = json!({
        "id": "left", "target": target, "phase": phase,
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
fn nothing_is_installed_unattended_after_a_check_that_failed() {
    let state = updater();
    enable_automatic(&state);
    let failed = Checked {
        channel: Channel::Stable,
        latest: Some(latest("999.0.0", Some(3_600_000))),
        checked_at: "2026-10-29T12:00:00Z".into(),
        error: Some("offline".into()),
    };
    state
        .settings
        .set_internal(&state.db, STATUS_KEY, json!(failed))
        .unwrap();

    assert!(status(&state).available);
    assert!(!offered_to(&state));
}

#[test]
fn a_build_taken_back_since_the_last_check_is_not_installed() {
    let build = Arc::new(AtomicU64::new(3_600_000));
    let state = updater_on(&stable_feed_at(build.clone()));
    enable_automatic(&state);
    check(&state).unwrap();
    left_at(&state, "complete");
    build.store(0, Ordering::SeqCst);

    assert!(!offered_to(&state));
    assert_eq!(phase_and_message(&state).0, "complete");
}

#[test]
fn a_build_numbered_zero_is_no_build_and_one_is() {
    let numbered = |build| {
        let feed = stable_feed_at(Arc::new(AtomicU64::new(build)));
        let (unattended, asked) = (updater_on(&feed), updater_on(&feed));
        enable_automatic(&unattended);
        check(&unattended).unwrap();
        let wanted = Target { build, ..target() };
        (offered_to(&unattended), install(&asked, wanted).is_ok())
    };

    assert_eq!(numbered(0), (false, false));
    assert_eq!(numbered(1), (true, true));
}

#[test]
fn the_updater_is_there_until_it_has_been_silent_for_90_seconds() {
    let state = updater();
    let ready_at = |age| {
        heartbeat(&state, "docker", age);
        status(&state).installer.ready
    };

    assert!(ready_at(80));
    assert!(!ready_at(90));
    assert!(ready_at(-5));
    assert!(!ready_at(-60));
}

#[test]
fn an_update_to_another_build_of_the_same_version_is_not_over() {
    let state = updater();
    let running = crate::services::settings::build_info();
    let next = Target {
        channel: Channel::Stable,
        version: running.version.to_string(),
        build: running.number + 1,
    };

    left_for(&state, "installing", &next);

    assert_eq!(phase_and_message(&state).0, "installing");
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
fn an_update_that_ended_is_left_as_it_is_by_a_server_that_installs_its_own_package() {
    for phase in ["complete", "failed", "deferred"] {
        let state = test_state();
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
