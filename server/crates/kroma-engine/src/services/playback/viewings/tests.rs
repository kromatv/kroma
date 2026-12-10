use std::time::Duration;

use tokio::sync::broadcast::Receiver;
use tokio::time::{Instant, sleep};

use super::*;
use crate::infra::events::Envelope;

fn viewing(session_id: &str) -> Viewing {
    Viewing {
        session_id: session_id.to_string(),
        user_id: "ana".into(),
        device: Device {
            id: Some("d1".into()),
            name: "Salon".into(),
        },
        item_id: "m1".into(),
        kind: Kind::Movie,
        position_ms: 0,
        duration_ms: Some(6_000_000),
        home: true,
    }
}

fn ending(credits_ms: Option<i64>) -> Ending {
    Ending {
        marks: ItemMarks {
            runtime_ms: Some(6_000_000),
            credits_ms,
        },
        played_percent: 90,
    }
}

fn playing(position_ms: i64) -> Playhead {
    Playhead {
        position_ms,
        duration_ms: Some(6_000_000),
        paused: false,
    }
}

fn paused(position_ms: i64) -> Playhead {
    Playhead {
        paused: true,
        ..playing(position_ms)
    }
}

fn watched() -> (Viewings, Receiver<Envelope>) {
    let bus = Bus::new();
    let rx = bus.subscribe();
    (Viewings::new(bus), rx)
}

fn heard(rx: &mut Receiver<Envelope>) -> Vec<serde_json::Value> {
    std::iter::from_fn(|| rx.try_recv().ok())
        .map(|env| serde_json::from_str(env.payload_for_modules().expect("for modules")).unwrap())
        .collect()
}

fn topics(rx: &mut Receiver<Envelope>) -> Vec<String> {
    heard(rx)
        .into_iter()
        .map(|event| event["type"].as_str().unwrap_or_default().to_string())
        .collect()
}

#[tokio::test(start_paused = true)]
async fn a_viewing_that_starts_is_told_to_modules_and_to_no_client() {
    let bus = Bus::new();
    let mut rx = bus.subscribe();
    let viewings = Viewings::new(bus);

    viewings.open(viewing("s1"), ending(None));

    let env = rx.try_recv().expect("told");
    assert!(env.payload_for("u1").is_none());
    let event: serde_json::Value =
        serde_json::from_str(env.payload_for_modules().unwrap()).unwrap();
    assert_eq!(
        event,
        serde_json::json!({
            "type": "viewing.started",
            "sessionId": "s1",
            "userId": "ana",
            "device": { "id": "d1", "name": "Salon" },
            "itemId": "m1",
            "kind": "movie",
            "positionMs": 0,
            "durationMs": 6_000_000,
            "home": true,
        })
    );
}

#[tokio::test(start_paused = true)]
async fn a_session_already_followed_is_not_started_twice() {
    let (viewings, mut rx) = watched();

    viewings.open(viewing("s1"), ending(None));
    viewings.open(viewing("s1"), ending(None));

    assert_eq!(topics(&mut rx), ["viewing.started"]);
}

#[tokio::test(start_paused = true)]
async fn a_pause_is_told_once_it_has_lasted_three_seconds() {
    let (viewings, mut rx) = watched();
    viewings.open(viewing("s1"), ending(None));

    viewings.beat("s1", paused(60_000));
    sleep(Duration::from_millis(2_900)).await;
    let early = topics(&mut rx);
    sleep(Duration::from_millis(200)).await;

    assert_eq!(early, ["viewing.started"]);
    let late = heard(&mut rx);
    assert_eq!(late.len(), 1);
    assert_eq!(late[0]["type"], "viewing.paused");
    assert_eq!(late[0]["positionMs"], 60_000);
}

#[tokio::test(start_paused = true)]
async fn a_brief_pause_tells_nobody() {
    let (viewings, mut rx) = watched();
    viewings.open(viewing("s1"), ending(None));

    viewings.beat("s1", paused(60_000));
    sleep(Duration::from_secs(1)).await;
    viewings.beat("s1", playing(61_000));
    sleep(Duration::from_secs(10)).await;

    assert_eq!(topics(&mut rx), ["viewing.started"]);
}

#[tokio::test(start_paused = true)]
async fn playing_again_after_a_told_pause_is_told_as_resumed() {
    let (viewings, mut rx) = watched();
    viewings.open(viewing("s1"), ending(None));
    viewings.beat("s1", paused(60_000));
    sleep(Duration::from_secs(4)).await;

    viewings.beat("s1", paused(60_000));
    viewings.beat("s1", playing(60_500));
    sleep(Duration::from_secs(4)).await;

    assert_eq!(
        topics(&mut rx),
        ["viewing.started", "viewing.paused", "viewing.resumed"]
    );
}

#[tokio::test(start_paused = true)]
async fn reaching_the_credits_is_told_once() {
    let (viewings, mut rx) = watched();
    viewings.open(viewing("s1"), ending(Some(5_400_000)));

    viewings.beat("s1", playing(5_390_000));
    viewings.beat("s1", playing(5_400_000));
    viewings.beat("s1", playing(5_410_000));

    assert_eq!(topics(&mut rx), ["viewing.started", "viewing.credits"]);
}

#[tokio::test(start_paused = true)]
async fn closing_past_the_credits_ends_the_viewing_and_short_of_them_stops_it() {
    let (viewings, mut rx) = watched();
    viewings.open(viewing("s1"), ending(Some(5_400_000)));
    viewings.open(viewing("s2"), ending(Some(5_400_000)));
    viewings.beat("s1", playing(5_500_000));
    viewings.beat("s2", playing(1_000_000));

    viewings.close("s1");
    viewings.close("s2");
    viewings.close("s2");

    let told = heard(&mut rx);
    let last: Vec<_> = told.iter().rev().take(2).collect();
    assert_eq!(last[1]["type"], "viewing.ended");
    assert_eq!(last[1]["sessionId"], "s1");
    assert_eq!(last[0]["type"], "viewing.stopped");
    assert_eq!(last[0]["sessionId"], "s2");
}

#[tokio::test(start_paused = true)]
async fn the_played_share_of_the_runtime_ends_a_title_with_no_credits() {
    let (viewings, mut rx) = watched();
    viewings.open(viewing("s1"), ending(None));
    viewings.beat("s1", playing(5_500_000));

    viewings.close("s1");

    assert_eq!(topics(&mut rx), ["viewing.started", "viewing.ended"]);
}

#[tokio::test(start_paused = true)]
async fn a_viewing_no_beat_reaches_is_stopped_by_the_reaper() {
    let (viewings, mut rx) = watched();
    viewings.open(viewing("quiet"), ending(None));
    viewings.open(viewing("alive"), ending(None));
    sleep(Duration::from_secs(25)).await;
    viewings.beat("alive", playing(25_000));
    sleep(Duration::from_secs(5)).await;

    viewings.reap(Instant::now());

    let told = heard(&mut rx);
    let last = told.last().expect("told");
    assert_eq!(last["type"], "viewing.stopped");
    assert_eq!(last["sessionId"], "quiet");
    assert_eq!(told.len(), 3);
}

#[tokio::test(start_paused = true)]
async fn a_beat_for_a_viewing_nobody_follows_tells_nothing() {
    let (viewings, mut rx) = watched();

    viewings.beat("ghost", paused(1_000));
    sleep(Duration::from_secs(4)).await;
    viewings.close("ghost");

    assert!(topics(&mut rx).is_empty());
}
