//! Integration tests for opt-in crash reporting: clients post crashes to the
//! public `/api/diagnostics/crash`, admins read them at
//! `/api/admin/diagnostics/crashes`. Driven through the real router. The ring is
//! process-global, so these assert on a unique marker rather than exact counts.

use axum::http::StatusCode;
use kroma_testing::alone;
use serde_json::{json, Value};

use crate::api::test_support::{raw, test_app};

fn crash(marker: &str) -> Value {
    json!({
        "message": format!("boom {marker}"),
        "stack": "at render\nat commit",
        "platform": "Android TV",
        "capturedAt": 1_700_000_000_000i64,
        "build": { "version": "1.2.3", "commit": "abc123" },
        "device": { "model": "BRAVIA 4K", "os": "Android TV 14" },
    })
}

fn find<'a>(crashes: &'a Value, marker: &str) -> Option<&'a Value> {
    crashes
        .as_array()?
        .iter()
        .find(|c| c["message"] == json!(format!("boom {marker}")))
}

#[tokio::test]
async fn a_valid_crash_is_accepted_and_surfaces_in_the_admin_list() {
    let t = test_app();
    let (status, body) = t
        .signed_out()
        .post("/api/diagnostics/crash", crash("alpha"))
        .await;
    assert_eq!(status, StatusCode::ACCEPTED);
    assert_eq!(body["ok"], json!(true));

    let (status, list) = t.owner().get("/api/admin/diagnostics/crashes").await;
    assert_eq!(status, StatusCode::OK);
    let record = find(&list["crashes"], "alpha").expect("the crash we just posted");
    assert_eq!(record["platform"], json!("Android TV"));
    assert_eq!(record["build"]["version"], json!("1.2.3"));
    assert_eq!(record["device"]["model"], json!("BRAVIA 4K"));
    assert!(record["seq"].as_u64().is_some());
    assert!(record["receivedAt"].as_i64().is_some());
}

#[tokio::test]
async fn a_crash_needs_no_session_but_the_admin_list_does() {
    let t = test_app();
    let (status, _) = t
        .signed_out()
        .post("/api/diagnostics/crash", crash("beta"))
        .await;
    assert_eq!(status, StatusCode::ACCEPTED);

    let (status, _) = t.signed_out().get("/api/admin/diagnostics/crashes").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (_id, member) = t.member("peon-d");
    let (status, _) = t
        .signed_in(&member)
        .get("/api/admin/diagnostics/crashes")
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn an_empty_message_is_rejected() {
    let t = test_app();
    let mut body = crash("gamma");
    body["message"] = json!("   ");
    let (status, _) = t.signed_out().post("/api/diagnostics/crash", body).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_malformed_body_is_rejected() {
    let t = test_app();
    let (status, _) = t
        .signed_out()
        .post(
            "/api/diagnostics/crash",
            json!({ "message": "no build or platform" }),
        )
        .await;
    assert!(status.is_client_error(), "{status}");
}

#[tokio::test]
async fn an_oversized_body_is_rejected_by_the_body_limit() {
    let t = test_app();
    let mut body = crash("delta");
    body["stack"] = json!("x".repeat(70_000));
    let (status, _, _) = raw(
        &t.app,
        "POST",
        "/api/diagnostics/crash",
        None,
        Some(body),
        &[],
    )
    .await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
}

#[tokio::test]
async fn a_crash_without_device_metadata_is_still_stored() {
    let t = test_app();
    let mut body = crash("epsilon");
    body.as_object_mut().unwrap().remove("device");
    let (status, _) = t.signed_out().post("/api/diagnostics/crash", body).await;
    assert_eq!(status, StatusCode::ACCEPTED);

    let (_, list) = t.owner().get("/api/admin/diagnostics/crashes").await;
    let record = find(&list["crashes"], "epsilon").expect("stored without device");
    assert_eq!(record["device"], json!(null));
}

#[tokio::test]
async fn a_client_that_crashes_again_and_again_is_told_to_slow_down() {
    let test = "a_client_that_crashes_again_and_again_is_told_to_slow_down";
    if let Some(mut again) = alone(&format!("api::it_diagnostics::{test}")) {
        assert!(again.status().unwrap().success());
        return;
    }
    let t = test_app();
    let mut answers = Vec::new();

    for _ in 0..31 {
        let (status, _) = t
            .signed_out()
            .post("/api/diagnostics/crash", crash("zeta"))
            .await;
        answers.push(status);
    }

    let taken = answers.iter().filter(|&&s| s == StatusCode::ACCEPTED);
    assert_eq!(taken.count(), 30);
    assert_eq!(answers.last(), Some(&StatusCode::TOO_MANY_REQUESTS));
}
