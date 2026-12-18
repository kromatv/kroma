use crate::downloads::test_support::{host_over, restarted};
use crate::rqbit::test_support::{engine_over, StubApi};
use crate::RqbitConfig;

fn outdated_after(started: RqbitConfig, wanted: Option<bool>, tag: &str) -> bool {
    let host = host_over(tag, &[]);
    let manager = restarted(&host);
    let stub = StubApi::serving(&[]);
    let engine = engine_over(&stub, started);
    *manager.rqbit.write().unwrap() = Some(engine.clone());

    manager.follow_the_utp_setting(wanted);

    manager.stop_rqbit();
    engine.is_outdated()
}

fn open(utp: bool) -> RqbitConfig {
    RqbitConfig {
        utp,
        ..RqbitConfig::default()
    }
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn an_engine_without_a_vpn_restarts_once_utp_is_turned_on_or_off() {
    assert!(outdated_after(open(false), Some(true), "utp-on"));
    assert!(outdated_after(open(true), Some(false), "utp-off"));
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn an_engine_that_already_matches_the_setting_keeps_running() {
    assert!(!outdated_after(open(true), Some(true), "utp-kept-on"));
    assert!(!outdated_after(open(false), Some(false), "utp-kept-off"));
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn an_engine_behind_the_vpn_ignores_utp() {
    let sealed = RqbitConfig {
        sealed: true,
        ..RqbitConfig::default()
    };

    assert!(!outdated_after(sealed, Some(true), "utp-sealed"));
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn a_setting_that_could_not_be_read_restarts_nothing() {
    assert!(!outdated_after(open(true), None, "utp-unread"));
}

#[test]
fn with_no_engine_running_there_is_nothing_to_restart() {
    let host = host_over("utp-none", &[]);
    let manager = restarted(&host);

    manager.follow_the_utp_setting(Some(true));

    assert!(manager.rqbit().is_none());
}
