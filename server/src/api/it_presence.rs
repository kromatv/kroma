use axum::http::StatusCode;
use serde_json::Value;
use tokio::sync::broadcast::Receiver;

use crate::api::test_support::{TestApp, send, test_app};
use crate::infra::events::{Envelope, ServerEvent};

fn browsing_heard(rx: &mut Receiver<Envelope>) -> usize {
    std::iter::from_fn(|| rx.try_recv().ok())
        .filter_map(|env| env.payload_for_modules().map(str::to_string))
        .filter_map(|text| serde_json::from_str::<Value>(&text).ok())
        .filter(|event| event["type"] == "presence.browsing")
        .count()
}

async fn get(t: &TestApp, path: &str) {
    let (status, _) = send(&t.app, "GET", path, Some(&t.token), None).await;
    assert_eq!(status, StatusCode::OK, "{path}");
}

#[tokio::test]
async fn the_home_asked_for_tells_modules_someone_browses() {
    let t = test_app();
    let mut rx = t.state.events.subscribe();

    get(&t, "/api/home").await;

    assert_eq!(browsing_heard(&mut rx), 1);
}

#[tokio::test]
async fn screens_asked_for_one_after_another_tell_modules_once() {
    let t = test_app();
    let mut rx = t.state.events.subscribe();

    get(&t, "/api/movies").await;
    get(&t, "/api/shows").await;
    get(&t, "/api/search?q=matrix").await;

    assert_eq!(browsing_heard(&mut rx), 1);
}

#[tokio::test]
async fn a_device_checking_in_tells_modules_nothing() {
    let t = test_app();
    let mut rx = t.state.events.subscribe();

    get(&t, "/api/status").await;
    get(&t, "/api/notifications").await;

    assert_eq!(browsing_heard(&mut rx), 0);
}

#[tokio::test]
async fn an_app_refreshing_after_the_catalogue_changed_tells_modules_nothing() {
    let t = test_app();
    let mut rx = t.state.events.subscribe();

    t.state.events.publish(ServerEvent::LibraryUpdated);
    get(&t, "/api/home").await;

    assert_eq!(browsing_heard(&mut rx), 0);
}
