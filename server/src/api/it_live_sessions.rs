use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{seed_session, test_app, TestApp};
use crate::model::Permission;

#[tokio::test]
async fn metrics_snapshot_is_admin_only() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/admin/metrics").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body.is_object());

    let m = t.member("metrics-member").1;
    let (status, _) = t.signed_in(&m).get("/api/admin/metrics").await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn terminate_session_is_idempotent_for_an_unknown_id() {
    let t = test_app();
    // No such live session -> still a clean ack (the client should stop anyway).
    let (status, body) = t
        .owner()
        .post(
            "/api/admin/sessions/ghost/stop",
            json!({ "message": "Session terminée par l'administrateur" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["ok"], json!(true));

    let m = t.member("terminate-member").1;
    let (status, _) = t
        .signed_in(&m)
        .post("/api/admin/sessions/ghost/stop", json!({}))
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn terminating_a_live_session_drops_it_and_tells_the_player_to_stop() {
    let t = test_app();
    let item = crate::api::test_support::demo_item_id("The Matrix");
    t.owner()
        .post(
            "/api/playback/ping",
            json!({ "sessionId": "sess-kill", "itemId": item, "positionMs": 5000 }),
        )
        .await;

    let mut rx = t.state.events.subscribe();
    let (status, body) = t
        .owner()
        .post(
            "/api/admin/sessions/sess-kill/stop",
            json!({ "message": "  Serveur en maintenance  " }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["ok"], json!(true));

    let mut frames = Vec::new();
    while let Ok(envelope) = rx.try_recv() {
        if let Some(json) = envelope.payload_for(&t.user_id) {
            frames.push(serde_json::from_str::<Value>(json).expect("event is json"));
        }
    }
    let types: Vec<&str> = frames.iter().map(|f| f["type"].as_str().unwrap()).collect();
    assert_eq!(types, ["playback.terminate", "playback.stopped"]);
    assert_eq!(frames[0]["sessionId"], json!("sess-kill"));
    assert_eq!(frames[0]["message"], json!("Serveur en maintenance"));
    assert_eq!(frames[1]["count"], json!(0));

    let (_, sessions) = t.owner().get("/api/admin/sessions").await;
    assert_eq!(sessions["sessions"].as_array().map(Vec::len), Some(0));

    let (status, _) = t
        .owner()
        .post(
            "/api/playback/ping",
            json!({ "sessionId": "sess-kill", "itemId": item, "positionMs": 6000 }),
        )
        .await;
    assert_eq!(status, StatusCode::GONE);
}

fn moderator(t: &TestApp, tag: &str, right: Permission) -> (String, String) {
    seed_session(
        &t.state,
        &format!("{tag}@test.dev"),
        tag,
        &[Permission::Playback, right],
    )
}

async fn panels_for(t: &TestApp, token: &str, user: &str) -> Vec<StatusCode> {
    let mut answers = Vec::new();
    for panel in ["most-watched", "history"] {
        let uri = format!("/api/admin/stats/{panel}?days=0&user={user}");
        answers.push(t.signed_in(token).get(&uri).await.0);
    }
    answers
}

#[tokio::test]
async fn a_moderator_cannot_narrow_the_dashboard_panels_to_another_account() {
    let t = test_app();
    let (own_id, own) = moderator(&t, "panel-mod", Permission::RequestsManage);

    let of_another = panels_for(&t, &own, &t.user_id).await;
    let of_nobody = panels_for(&t, &own, "").await;
    let of_itself = panels_for(&t, &own, &own_id).await;
    let by_the_owner = panels_for(&t, &t.token, &own_id).await;

    assert_eq!(of_another, [StatusCode::FORBIDDEN; 2]);
    assert_eq!(of_nobody, [StatusCode::OK; 2]);
    assert_eq!(of_itself, [StatusCode::OK; 2]);
    assert_eq!(by_the_owner, [StatusCode::OK; 2]);
}

#[tokio::test]
async fn a_moderator_without_users_manage_cannot_end_a_session() {
    let t = test_app();
    let item = crate::api::test_support::demo_item_id("The Matrix");
    let ping = json!({ "sessionId": "sess-mod", "itemId": item, "positionMs": 5000 });
    t.owner().post("/api/playback/ping", ping).await;
    let (_, reports) = moderator(&t, "stop-reports", Permission::ReportsManage);
    let (_, requests) = moderator(&t, "stop-requests", Permission::RequestsManage);
    let stop = "/api/admin/sessions/sess-mod/stop";

    let by_reports = t.signed_in(&reports).post(stop, json!({})).await;
    let by_requests = t.signed_in(&requests).post(stop, json!({})).await;

    let (_, sessions) = t.owner().get("/api/admin/sessions").await;
    assert_eq!(by_reports.0, StatusCode::FORBIDDEN);
    assert_eq!(by_requests.0, StatusCode::FORBIDDEN);
    assert_eq!(sessions["sessions"].as_array().map(Vec::len), Some(1));
}
