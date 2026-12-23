use axum::http::StatusCode;

use crate::api::it_offline_downloads::clip_with;
use crate::api::test_support::{
    TestApp, demo_item_id, media_ticket_for, seed_playable_item, test_app, text, ticketed,
};

async fn track(t: &TestApp, item: &str, index: &str) -> (StatusCode, String) {
    let ticket = media_ticket_for(&t.state, &t.token);
    let uri = ticketed(&format!("/api/items/{item}/subtitles/{index}"), &ticket);
    text(&t.app, "GET", &uri, None, None).await
}

#[tokio::test]
async fn a_track_that_is_not_a_number_is_refused_and_a_title_with_no_file_has_none() {
    let t = test_app();
    let film = demo_item_id("The Matrix");

    let (unnumbered, _) = track(&t, &film, "french.vtt").await;
    let (no_file, _) = track(&t, &film, "0.vtt").await;

    assert_eq!(unnumbered, StatusCode::BAD_REQUEST);
    assert_eq!(no_file, StatusCode::NOT_FOUND);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_track_inside_the_file_reads_the_same_the_second_time() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", &clip_with(1, 1));

    let (first_status, first) = track(&t, &film, "0.vtt").await;
    let (again_status, again) = track(&t, &film, "0").await;

    assert_eq!(first_status, StatusCode::OK);
    assert!(first.starts_with("WEBVTT"), "{first}");
    assert!(first.contains("Bonjour"), "{first}");
    assert_eq!((again_status, again), (StatusCode::OK, first));
}
