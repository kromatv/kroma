use super::*;
use crate::rqbit::RqbitConfig;
use crate::rqbit::test_support::{StubApi, engine_over};

const LINK: &str = "magnet:?xt=urn:btih:192202572932341be69b679e0c4997fb28aea0d7";
const NO_WAIT: [Duration; 2] = [Duration::ZERO, Duration::ZERO];
const LONG_WAIT: [Duration; 1] = [Duration::from_secs(3600)];

#[test]
fn a_link_never_tried_is_due_on_its_first_turn() {
    let retries = Retries::new(&LONG_WAIT);

    assert_eq!(retries.due(LINK), Some(0));
}

#[test]
fn a_link_that_ran_dry_waits_before_its_next_turn() {
    let retries = Retries::new(&LONG_WAIT);

    let next = retries.ran_dry(LINK);

    assert!(matches!(next, Next::After { tries: 1, .. }));
    assert_eq!(retries.due(LINK), None);
}

#[test]
fn once_its_wait_is_over_the_link_comes_due_one_turn_further() {
    let retries = Retries::new(&NO_WAIT);

    retries.ran_dry(LINK);
    retries.ran_dry(LINK);

    assert_eq!(retries.due(LINK), Some(2));
}

#[test]
fn the_try_after_the_last_wait_gives_up_and_starts_the_link_afresh() {
    let retries = Retries::new(&NO_WAIT);
    retries.ran_dry(LINK);
    retries.ran_dry(LINK);

    let next = retries.ran_dry(LINK);

    assert!(matches!(next, Next::GiveUp { tries: 3 }));
    assert_eq!(retries.due(LINK), Some(0));
}

#[test]
fn a_forgotten_link_is_due_at_once() {
    let retries = Retries::new(&LONG_WAIT);
    retries.ran_dry(LINK);

    retries.forget(LINK);

    assert_eq!(retries.due(LINK), Some(0));
}

#[test]
fn only_rqbit_running_out_of_peers_reads_as_a_dry_add() {
    assert!(ran_dry(
        "error adding torrent: input address stream exhausted, no way to discover torrent metainfo"
    ));
    assert!(ran_dry(
        "error adding torrent: no known way to resolve peers (no DHT, no trackers, no initial_peers)"
    ));
    assert!(!ran_dry("error adding torrent: error decoding torrent"));
}

fn engine_with(sealed: bool) -> std::sync::Arc<RqbitEngine> {
    let stub = StubApi::serving(&[]);
    engine_over(
        &stub,
        RqbitConfig {
            sealed,
            ..RqbitConfig::default()
        },
    )
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "starts a process, and a component starts none")]
fn behind_the_vpn_the_last_dry_try_fails_saying_what_to_add_instead() {
    let engine = engine_with(true);
    for _ in 0..WAITS.len() {
        engine.retries.ran_dry(LINK);
    }

    let failed = after_a_dry_try(&engine, LINK);

    assert!(!failed.is::<LookingAgain>());
    assert!(
        failed.to_string().starts_with(
            "no peer reached through the VPN had this torrent's metadata after 7 tries."
        ),
        "{failed}"
    );
    assert!(
        failed
            .to_string()
            .ends_with("or a magnet with an HTTP tracker")
    );
    assert_eq!(engine.retries.due(LINK), Some(0));
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "starts a process, and a component starts none")]
fn without_a_vpn_the_last_dry_try_fails_saying_how_many_were_made() {
    let engine = engine_with(false);
    for _ in 0..WAITS.len() {
        engine.retries.ran_dry(LINK);
    }

    let failed = after_a_dry_try(&engine, LINK);

    assert_eq!(
        failed.to_string(),
        "no peer had this torrent's metadata after 7 tries"
    );
}
