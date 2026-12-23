use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{get, raw, seed_playable_item, seed_session, test_app};
use crate::model::Permission;

#[tokio::test]
async fn transcodes_names_the_silicon_even_when_nothing_is_re_encoding() {
    let t = test_app();
    let (status, body) = get(&t.app, "/api/admin/transcodes", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["sessions"].as_array().map(Vec::len), Some(0));
    assert_eq!(body["encoding"], json!(0));
    assert_eq!(body["cacheBytes"], json!(0));

    let hardware = &body["hardware"];
    assert!(hardware["accel"].as_str().is_some_and(|a| !a.is_empty()));
    assert!(hardware["reason"].as_str().is_some_and(|r| !r.is_empty()));
    assert!(hardware["accelerated"].is_boolean());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_film_being_re_encoded_is_listed_by_its_title() {
    let t = test_app();
    let dir = kroma_testing::temp_dir("it-admin-transcodes");
    let clip = std::fs::read(kroma_testing::clip(dir.path())).unwrap();
    let film = seed_playable_item(&t.state, "Heat", &clip);
    let uri = format!("/api/items/{film}/hls/h264-copy/0/0/index.m3u8");
    let (started, _, _) = raw(&t.app, "GET", &uri, Some(&t.token), None, &[]).await;

    let (status, body) = get(&t.app, "/api/admin/transcodes", Some(&t.token)).await;

    assert_eq!(started, StatusCode::OK);
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["encoding"], 1);
    assert_eq!(body["sessions"][0]["itemId"], json!(film));
    assert_eq!(body["sessions"][0]["title"], "Heat");
}

#[tokio::test]
async fn transcodes_is_admin_only() {
    let t = test_app();
    let (_, member) = seed_session(
        &t.state,
        "transcodes-member@test.dev",
        "transcodes-member",
        &[Permission::Playback],
    );
    let (status, _) = get(&t.app, "/api/admin/transcodes", Some(&member)).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}
