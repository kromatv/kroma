//! What modules hear of a viewing through the heartbeat: who started what on
//! which device, whether it is in the server's house, and how it ended.

use std::time::Duration;

use axum::http::StatusCode;
use serde_json::{Value, json};
use tokio::sync::broadcast::Receiver;

use crate::api::test_support::{TestApp, demo_item_id, test_app};
use crate::db;
use crate::infra::events::Envelope;

fn viewings_heard(rx: &mut Receiver<Envelope>) -> Vec<Value> {
    std::iter::from_fn(|| rx.try_recv().ok())
        .filter_map(|env| env.payload_for_modules().map(str::to_string))
        .filter_map(|text| serde_json::from_str::<Value>(&text).ok())
        .filter(|event| {
            event["type"]
                .as_str()
                .is_some_and(|t| t.starts_with("viewing."))
        })
        .collect()
}

async fn beat(t: &TestApp, body: Value) {
    let (status, _) = t.owner().post("/api/playback/ping", body).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

async fn stop(t: &TestApp, session_id: &str) {
    let body = json!({ "sessionId": session_id });
    let (status, _) = t.owner().post("/api/playback/stop", body).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn a_viewing_is_told_with_its_account_its_device_and_its_house_and_stops_when_left_early() {
    let t = test_app();
    let item = demo_item_id("The Matrix");
    let mut rx = t.state.events.subscribe();

    beat(&t, json!({ "sessionId": "s1", "itemId": item, "positionMs": 60_000, "durationMs": 8_160_000, "device": "Salon" })).await;
    beat(
        &t,
        json!({ "sessionId": "s1", "itemId": item, "positionMs": 70_000, "durationMs": 8_160_000 }),
    )
    .await;
    stop(&t, "s1").await;

    let heard = viewings_heard(&mut rx);
    let device = db::session_device_id(&t.state.db, &t.token).unwrap();
    assert_eq!(heard.len(), 2, "{heard:?}");
    assert_eq!(heard[0]["type"], "viewing.started");
    assert_eq!(heard[0]["itemId"], json!(item));
    assert_eq!(heard[0]["kind"], "movie");
    assert_eq!(heard[0]["userId"], json!(t.user_id));
    assert_eq!(heard[0]["device"], json!({ "id": device, "name": "Salon" }));
    assert_eq!(heard[0]["home"], true);
    assert_eq!(heard[1]["type"], "viewing.stopped");
    assert_eq!(heard[1]["positionMs"], 70_000);
}

#[tokio::test]
async fn a_viewing_stopped_past_the_played_share_is_told_as_ended() {
    let t = test_app();
    let item = demo_item_id("The Matrix");
    let mut rx = t.state.events.subscribe();

    beat(&t, json!({ "sessionId": "s1", "itemId": item, "positionMs": 8_000_000, "durationMs": 8_160_000 })).await;
    stop(&t, "s1").await;

    let topics: Vec<Value> = viewings_heard(&mut rx)
        .into_iter()
        .map(|e| e["type"].clone())
        .collect();
    assert_eq!(topics, [json!("viewing.started"), json!("viewing.ended")]);
}

#[tokio::test]
async fn another_account_cannot_end_a_viewing_it_does_not_own() {
    let t = test_app();
    let item = demo_item_id("The Matrix");
    let (_, other) = t.member("other");
    let mut rx = t.state.events.subscribe();
    beat(
        &t,
        json!({ "sessionId": "s1", "itemId": item, "positionMs": 1_000 }),
    )
    .await;

    let body = json!({ "sessionId": "s1" });
    t.signed_in(&other).post("/api/playback/stop", body).await;

    let topics: Vec<Value> = viewings_heard(&mut rx)
        .into_iter()
        .map(|e| e["type"].clone())
        .collect();
    assert_eq!(topics, [json!("viewing.started")]);
}

#[tokio::test]
async fn a_player_that_counts_below_zero_is_at_the_start_of_its_title() {
    let t = test_app();
    let item = demo_item_id("The Matrix");
    let mut rx = t.state.events.subscribe();

    beat(
        &t,
        json!({ "sessionId": "s1", "itemId": item, "positionMs": -5 }),
    )
    .await;
    let (_, admin) = t.owner().get("/api/admin/sessions").await;
    stop(&t, "s1").await;

    let heard = viewings_heard(&mut rx);
    assert_eq!(admin["sessions"][0]["positionMs"], 0);
    assert_eq!(heard[0]["positionMs"], 0);
    assert_eq!(heard[1]["positionMs"], 0);
}

#[tokio::test]
async fn an_account_that_plays_is_an_account_seen() {
    let t = test_app();
    let seen = || {
        let last = "SELECT last_seen FROM users WHERE id = ?1";
        t.state
            .db
            .value::<Option<String>>(last, [&t.user_id])
            .unwrap()
    };
    let before = seen();

    beat(
        &t,
        json!({ "sessionId": "s1", "itemId": demo_item_id("The Matrix"), "positionMs": 0 }),
    )
    .await;

    let written = tokio::time::timeout(Duration::from_secs(10), async {
        while seen().is_none() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    })
    .await;

    assert_eq!(before, None);
    assert!(written.is_ok());
}

#[tokio::test]
async fn the_dashboard_is_told_of_the_first_beat_as_a_start_and_of_the_next_as_a_change() {
    let t = test_app();
    let at = |position| json!({ "sessionId": "s1", "itemId": demo_item_id("The Matrix"), "positionMs": position });
    let mut rx = t.state.events.subscribe();

    beat(&t, at(0)).await;
    beat(&t, at(10_000)).await;

    let told: Vec<Value> = std::iter::from_fn(|| rx.try_recv().ok())
        .filter_map(|envelope| serde_json::from_str(envelope.payload_for(&t.user_id)?).ok())
        .map(|event: Value| event["type"].clone())
        .filter(|topic| topic.as_str().unwrap().starts_with("playback."))
        .collect();
    assert_eq!(told, ["playback.started", "playback.updated"]);
}
