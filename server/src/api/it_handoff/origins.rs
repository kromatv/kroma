use axum::http::{HeaderMap, StatusCode};
use serde_json::json;

use crate::api::test_support::{TestApp, raw, test_app};

use super::{PHONE_IP, TV_IP, announce, approval, grant, listed, poll_status, secret};

// What a page on the web presents, and can only present. `null` is not here: a
// packaged Samsung or LG shell reports it too, so it announces and confirms
// instead of being refused (see `crate::api::origin`).
const A_PAGE: &[&str] = &["https://evil.example", "http://evil.example:8080"];

// What a client presents: a shell loaded off the device it runs on, or a dev
// server on this machine or this network.
const A_CLIENT: &[&str] = &[
    "file://",
    "tauri://localhost",
    "http://localhost:5174",
    "http://192.168.1.20:5174",
];

async fn announce_from_a_browser_at(t: &TestApp, device_id: &str, origin: &str) -> StatusCode {
    let body = json!({ "deviceId": device_id, "name": "Salon", "platform": "tvOS" });
    let (status, _headers, _body) = raw(
        &t.app,
        "POST",
        "/api/handoff/announce",
        None,
        Some(body),
        &[("x-forwarded-for", TV_IP), ("origin", origin)],
    )
    .await;
    status
}

async fn allowed_to_read(t: &TestApp, origin: &str) -> Option<String> {
    let headers = [("origin", origin)];
    let (_, answered, _) = raw(&t.app, "GET", "/api/auth/config", None, None, &headers).await;
    named(&answered, "access-control-allow-origin")
}

// What a browser asks before a `POST` of its own to `uri`.
async fn preflight(t: &TestApp, uri: &str, origin: &str) -> HeaderMap {
    let headers = [
        ("origin", origin),
        ("access-control-request-method", "POST"),
        (
            "access-control-request-headers",
            "content-type,authorization",
        ),
    ];
    raw(&t.app, "OPTIONS", uri, None, None, &headers).await.1
}

fn named(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(str::to_string)
}

#[tokio::test]
async fn a_preflight_names_the_method_and_headers_it_allows() {
    let t = test_app();

    let answered = preflight(&t, "/api/auth/quickconnect/initiate", "file://").await;

    let allowed = |what: &str| named(&answered, &format!("access-control-allow-{what}"));
    assert_eq!(allowed("methods").as_deref(), Some("POST"));
    assert_eq!(
        allowed("headers").as_deref(),
        Some("content-type,authorization")
    );
}

#[tokio::test]
async fn a_page_on_the_web_cannot_raise_a_beacon_of_its_own() {
    // The whole approval is a tap, so a beacon a stranger's page raised on this
    // network is a row in every phone's list that anybody may hand an account.
    let t = test_app();
    for origin in A_PAGE {
        assert_eq!(
            announce_from_a_browser_at(&t, "tv-salon-01", origin).await,
            StatusCode::FORBIDDEN,
            "announced from {origin}"
        );
    }

    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), 0);
}

#[tokio::test]
async fn a_shell_on_the_device_or_on_this_network_raises_one() {
    // One device id per origin: a television re-announcing replaces its own row.
    let t = test_app();
    for (n, origin) in A_CLIENT.iter().enumerate() {
        assert_eq!(
            announce_from_a_browser_at(&t, &format!("tv-shell-{n:02}"), origin).await,
            StatusCode::OK,
            "refused {origin}"
        );
    }

    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), A_CLIENT.len());
}

#[tokio::test]
async fn a_page_on_the_web_cannot_collect_a_grant_left_for_a_television() {
    // The television sends no origin at all, which is what a native client is.
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;
    let status = grant(&t, approval(&beacon), PHONE_IP).await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let body = json!({ "secret": secret(&beacon) });
    for route in ["/api/handoff/poll", "/api/handoff/leave"] {
        let (status, _, _) = raw(
            &t.app,
            "POST",
            route,
            None,
            Some(body.clone()),
            &[("origin", "https://evil.example")],
        )
        .await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{route} answered a page");
    }

    assert_eq!(poll_status(&t, &beacon).await, "authorized");
}

#[tokio::test]
async fn the_preflight_a_browser_sends_first_already_refuses_a_page() {
    // A JSON body is not a simple request, so this is the round trip that
    // decides whether the announce is ever sent.
    let t = test_app();

    let page = preflight(&t, "/api/handoff/announce", "https://evil.example").await;
    let shell = preflight(&t, "/api/handoff/announce", "file://").await;

    let origin = "access-control-allow-origin";
    assert_eq!(named(&page, origin), None);
    assert_eq!(named(&shell, origin).as_deref(), Some("file://"));
}

#[tokio::test]
async fn a_page_on_the_web_may_ask_but_may_not_read() {
    let t = test_app();
    // A packaged television shell reports `null` and has nothing else to report,
    // so it reads its own answers even though it may not raise a beacon.
    for origin in ["null", "file://", "http://localhost:5174"] {
        assert_eq!(
            allowed_to_read(&t, origin).await.as_deref(),
            Some(origin),
            "refused {origin}"
        );
    }
    assert_eq!(allowed_to_read(&t, "https://evil.example").await, None);
}
