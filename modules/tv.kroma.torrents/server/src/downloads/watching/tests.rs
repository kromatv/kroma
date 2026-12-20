use std::cell::Cell;
use std::time::{Duration, Instant};

use kroma::host::testing::StubHost;
use serde_json::{json, Value};

use super::*;
use crate::downloads::test_support::{host_over, restarted};
use crate::rqbit::test_support::{engine_over, StubApi};
use crate::RqbitConfig;

const LIMITS: &str = "POST /torrents/limits";
const HOUR: Duration = Duration::from_secs(60 * 60);
const WATCHING_BPS: u64 = 5120 * 1024;

fn viewing(topic: &str, session: &str) -> Viewing {
    serde_json::from_value(json!({
        "type": topic,
        "sessionId": session,
        "device": { "id": "d1", "name": "Salon TV" },
        "itemId": "m1",
        "kind": "movie",
        "positionMs": 0,
        "durationMs": 6_000_000,
        "home": true
    }))
    .unwrap()
}

fn heard(turns: &[(&str, &str)], at: Instant) -> Watching {
    let mut watching = Watching::default();
    for (topic, session) in turns {
        watching.hear(&viewing(topic, session), at);
    }
    watching
}

fn engine_answering(host: StubHost) -> (StubHost, std::sync::Arc<DownloadManager>, StubApi) {
    let manager = restarted(&host);
    let stub = StubApi::serving(&[(LIMITS, 200, "{}")]);
    *manager.rqbit.write().unwrap() = Some(engine_over(&stub, RqbitConfig::default()));
    (host.with_service(manager.clone()), manager, stub)
}

async fn hear(host: &StubHost, topic: &str) {
    crate::viewing::heard(kroma::testing::ctx(host.clone()), viewing(topic, "s1"))
        .await
        .unwrap();
}

fn pushed_down_ceilings(stub: &StubApi) -> Vec<Value> {
    stub.seen(LIMITS)
        .into_iter()
        .map(|seen| serde_json::from_slice::<Value>(&seen.body).unwrap()["download_bps"].clone())
        .collect()
}

#[test]
fn a_started_viewing_is_open_until_it_ends() {
    let now = Instant::now();
    let mut started = heard(&[("viewing.started", "s1")], now);
    let mut ended = heard(&[("viewing.started", "s1"), ("viewing.ended", "s1")], now);

    assert!(started.anyone(now));
    assert!(!ended.anyone(now));
}

#[test]
fn a_pause_keeps_the_viewing_open_and_a_stop_closes_it() {
    let now = Instant::now();
    let mut paused = heard(&[("viewing.started", "s1"), ("viewing.paused", "s1")], now);
    let mut stopped = heard(
        &[("viewing.started", "s1"), ("viewing.paused", "s1"), ("viewing.stopped", "s1")],
        now,
    );

    assert!(paused.anyone(now));
    assert!(!stopped.anyone(now));
}

#[test]
fn one_viewing_ending_leaves_another_open() {
    let now = Instant::now();
    let mut watching = heard(
        &[("viewing.started", "s1"), ("viewing.started", "s2"), ("viewing.ended", "s1")],
        now,
    );

    assert!(watching.anyone(now));
}

#[test]
fn a_viewing_whose_end_never_arrived_is_forgotten_after_six_hours() {
    let started = Instant::now();
    let mut watching = heard(&[("viewing.started", "s1")], started);

    assert!(watching.anyone(started + 5 * HOUR));
    assert!(!watching.anyone(started + 6 * HOUR));
}

#[test]
fn someone_browsing_counts_for_three_minutes_after_the_core_last_said_so() {
    let now = Instant::now();
    let mut watching = Watching::default();

    watching.hear_browsing(now);

    assert!(watching.anyone(now + Duration::from_secs(179)));
    assert!(!watching.anyone(now + Duration::from_secs(180)));
}

#[test]
fn a_turn_is_told_once_and_again_when_it_turns_back() {
    let now = Instant::now();
    let mut watching = Watching::default();
    watching.hear_browsing(now);

    let first = watching.turned(now);
    let soon = watching.turned(now + Duration::from_secs(60));
    let after = watching.turned(now + BROWSING_LASTS);

    assert_eq!([first, soon, after], [Some(true), None, Some(false)]);
}

#[test]
fn the_ceiling_for_while_watching_is_read_at_most_once_a_minute() {
    let now = Instant::now();
    let reads = Cell::new(0);
    let read = || {
        reads.set(reads.get() + 1);
        Some(1024)
    };
    let mut watching = Watching::default();

    let first = watching.ceiling(now, read);
    let soon = watching.ceiling(now + Duration::from_secs(59), read);
    let later = watching.ceiling(now + Duration::from_secs(60), read);

    assert_eq!([first, soon, later], [Some(1024); 3]);
    assert_eq!(reads.get(), 2);
}

#[test]
fn the_lower_ceiling_holds_and_none_is_unlimited() {
    assert_eq!(lowest(Some(5), Some(9)), Some(5));
    assert_eq!(lowest(Some(9), Some(5)), Some(5));
    assert_eq!(lowest(None, Some(9)), Some(9));
    assert_eq!(lowest(Some(5), None), Some(5));
    assert_eq!(lowest(None, None), None);
}

#[tokio::test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
async fn a_title_playing_slows_the_engine_down_and_its_end_gives_the_speed_back() {
    let (host, manager, stub) = engine_answering(host_over("watching-slows", &[]));

    hear(&host, "viewing.started").await;
    hear(&host, "viewing.ended").await;

    assert_eq!(pushed_down_ceilings(&stub), [json!(WATCHING_BPS), Value::Null]);
    manager.stop_rqbit();
}

#[tokio::test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
async fn an_admin_ceiling_already_below_the_one_for_watching_is_kept() {
    let lower = host_over("watching-keeps-lower", &[]).with_setting(DOWN_KBPS_KEY, json!(1024));
    let (host, manager, stub) = engine_answering(lower);

    hear(&host, "viewing.started").await;

    assert_eq!(pushed_down_ceilings(&stub), [json!(1024 * 1024)]);
    manager.stop_rqbit();
}

#[tokio::test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
async fn someone_browsing_slows_the_engine_down() {
    let (host, manager, stub) = engine_answering(host_over("browsing-slows", &[]));

    crate::viewing::browsing(kroma::testing::ctx(host.clone()), json!({ "type": BROWSING_TOPIC }))
        .await
        .unwrap();

    assert_eq!(pushed_down_ceilings(&stub), [json!(WATCHING_BPS)]);
    manager.stop_rqbit();
}
