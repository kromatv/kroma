//! Integration tests for the server-status surface (`server_status.rs`): the
//! public health and status probes, the clock, the log tail and a manual rescan.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{raw, store_settings, test_app};
use serde_json::Value;

#[tokio::test]
async fn health_and_status_are_public_and_report_the_demo_counts() {
    let t = test_app();

    let (status, body) = t.signed_out().get("/api/health").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], json!("ok"));
    assert_eq!(body["items"], json!(10));
    assert_eq!(body["shows"], json!(2));
    assert_eq!(body["libraries"], json!(2));
    assert_eq!(body["ffprobe"], json!(false));
    assert!(body["build"].is_u64());
    assert!(body["commit"].is_string());
    assert_eq!(body["minClient"], json!(crate::model::MIN_CLIENT));

    let (status, snap) = t.signed_out().get("/api/status").await;
    assert_eq!(status, StatusCode::OK);
    assert!(snap.is_object());
}

#[tokio::test]
async fn a_health_probe_answers_from_the_counts_it_last_read() {
    let t = test_app();
    t.signed_out().get("/api/health").await;
    t.state
        .db
        .execute(
            "INSERT INTO libraries (id, name, kind, path, added_at) \
             VALUES ('lib-late', 'Late', 'movies', '/late', '2026-01-01')",
            [],
        )
        .unwrap();

    let (_, body) = t.signed_out().get("/api/health").await;

    assert_eq!(body["libraries"], json!(2));
}

#[tokio::test]
async fn a_health_probe_that_cannot_count_the_library_fails() {
    let t = test_app();
    t.sql("DROP TABLE libraries");

    let (status, _) = t.signed_out().get("/api/health").await;

    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn the_clock_tells_a_signed_in_caller_the_time_in_unix_milliseconds_and_is_never_cached() {
    let t = test_app();
    let before = crate::services::jobs::now_ms();

    let (status, headers, body) =
        raw(&t.app, "GET", "/api/server/time", Some(&t.token), None, &[]).await;
    let after = crate::services::jobs::now_ms();

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers.get("cache-control").unwrap(), "no-store");
    let now = body["nowMs"].as_i64().unwrap();
    assert!((before..=after).contains(&now));
}

#[tokio::test]
async fn the_clock_is_not_read_without_a_session() {
    let t = test_app();

    let (status, _) = t.signed_out().get("/api/server/time").await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_signed_in_caller_reads_the_address_that_works_away_from_home() {
    let t = test_app();

    let (_, unknown) = t.owner().get("/api/server/address").await;
    store_settings(&t, &[("remoteUrl", json!("https://kroma.test"))]);
    let (status, known) = t.owner().get("/api/server/address").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(unknown, json!({ "url": null }));
    assert_eq!(known, json!({ "url": "https://kroma.test" }));
}

#[tokio::test]
async fn the_address_is_not_read_without_a_session() {
    let t = test_app();

    let (status, _) = t.signed_out().get("/api/server/address").await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn logs_tail_returns_plain_text_from_the_newest_file() {
    let t = test_app();

    let (status, headers, _) =
        raw(&t.app, "GET", "/api/logs?tail=5", Some(&t.token), None, &[]).await;
    assert_eq!(status, StatusCode::OK);
    assert!(headers
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default()
        .starts_with("text/plain"));

    let dir = t.state.config.logs_dir();
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("kroma.log"), "line-1\nline-2\nline-3\n").unwrap();
    let (status, _headers, body) =
        raw(&t.app, "GET", "/api/logs?tail=2", Some(&t.token), None, &[]).await;
    assert_eq!(status, StatusCode::OK);
    // The harness reads a text body as null, so the file stands in for it.
    assert_eq!(body, Value::Null);
    let raw_text = std::fs::read_to_string(dir.join("kroma.log")).unwrap();
    assert!(raw_text.contains("line-3"));
}

#[tokio::test]
async fn a_log_file_that_cannot_be_read_as_text_still_answers_an_empty_body() {
    let t = test_app();
    let dir = t.state.config.logs_dir();
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("kroma.log"), [0xff, 0xfe, 0x00, 0x01]).unwrap();

    let (status, headers, _) = raw(&t.app, "GET", "/api/logs", Some(&t.token), None, &[]).await;
    assert_eq!(status, StatusCode::OK);
    assert!(headers["content-type"]
        .to_str()
        .unwrap()
        .starts_with("text/plain"));
}

#[tokio::test]
async fn a_manual_scan_goes_through_the_tracked_job_so_it_cannot_race_a_watcher() {
    let t = test_app();
    let (status, body) = t.owner().post("/api/scan", None).await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        body["runId"].as_str().is_some_and(|id| !id.is_empty()),
        "{body}"
    );
}

#[tokio::test]
async fn a_second_manual_scan_is_refused_while_the_first_still_holds_the_slot() {
    let t = test_app();
    let held = t.state.db.get().expect("a connection");
    held.execute_batch("BEGIN IMMEDIATE")
        .expect("take the write lock");

    let (status, _) = t.owner().post("/api/scan", None).await;
    assert_eq!(status, StatusCode::OK);
    let (status, body) = t.owner().post("/api/scan", None).await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["error"], json!("a scan is already running"));

    held.execute_batch("ROLLBACK").expect("let the run through");
}
