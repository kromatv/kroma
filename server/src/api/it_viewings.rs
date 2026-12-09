//! What modules hear of a viewing through the heartbeat: who started what on
//! which device, whether it is in the server's house, and how it ended.

use axum::http::StatusCode;
use serde_json::{Value, json};
use tokio::sync::broadcast::Receiver;

use crate::api::test_support::{TestApp, demo_item_id, seed_session, send, test_app};
use crate::db;
use crate::infra::events::Envelope;
use crate::model::Permission;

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
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(body),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

async fn stop(t: &TestApp, session_id: &str) {
    let body = json!({ "sessionId": session_id });
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/stop",
        Some(&t.token),
        Some(body),
    )
    .await;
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
    let (_, other) = seed_session(&t.state, "other@test.dev", "other", &[Permission::Playback]);
    let mut rx = t.state.events.subscribe();
    beat(
        &t,
        json!({ "sessionId": "s1", "itemId": item, "positionMs": 1_000 }),
    )
    .await;

    let body = json!({ "sessionId": "s1" });
    send(
        &t.app,
        "POST",
        "/api/playback/stop",
        Some(&other),
        Some(body),
    )
    .await;

    let topics: Vec<Value> = viewings_heard(&mut rx)
        .into_iter()
        .map(|e| e["type"].clone())
        .collect();
    assert_eq!(topics, [json!("viewing.started")]);
}
