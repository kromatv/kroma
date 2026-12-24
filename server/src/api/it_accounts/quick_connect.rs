use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, raw, store_settings, test_app};

const INITIATE: &str = "/api/auth/quickconnect/initiate";

async fn initiate(t: &TestApp, previous: Option<Value>) -> Value {
    let (status, issued) = t.signed_out().post(INITIATE, previous).await;
    assert_eq!(status, StatusCode::OK);
    issued
}

async fn poll(t: &TestApp, issued: &Value) -> Value {
    let secret = issued["secret"].as_str().expect("a poll secret");
    let uri = format!("/api/auth/quickconnect/poll?secret={secret}");
    let (status, answer) = t.signed_out().get(&uri).await;
    assert_eq!(status, StatusCode::OK);
    answer
}

async fn approve(t: &TestApp, issued: &Value) -> StatusCode {
    let code = json!({ "code": issued["code"] });
    t.owner()
        .post("/api/auth/quickconnect/authorize", code)
        .await
        .0
}

#[tokio::test]
async fn quick_connect_initiate_then_poll_states() {
    let t = test_app();

    let issued = initiate(&t, None).await;

    assert!(!issued["code"].as_str().unwrap_or_default().is_empty());
    // No web_url in the test config and no remoteUrl setting -> no authorize URL.
    assert!(issued["authorizeUrl"].is_null());
    assert_eq!(poll(&t, &issued).await["status"], json!("pending"));
    let nobodys = json!({ "secret": "nope" });
    assert_eq!(poll(&t, &nobodys).await["status"], json!("expired"));
}

#[tokio::test]
async fn the_poll_secret_can_travel_in_a_header_instead_of_the_url() {
    // A URL is written into every access log the request passes through, so
    // newer devices send the secret as a header and no query at all. A required
    // query field would reject them before the handler ever looked.
    let t = test_app();
    let issued = initiate(&t, None).await;
    let secret = issued["secret"].as_str().expect("a poll secret");
    let header = [("x-kroma-pairing-secret", secret)];

    let (status, _, body) = raw(
        &t.app,
        "GET",
        "/api/auth/quickconnect/poll",
        None,
        None,
        &header,
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], "pending");
}

#[tokio::test]
async fn a_poll_with_neither_header_nor_query_is_simply_unknown() {
    let t = test_app();
    let (status, body) = t.signed_out().get("/api/auth/quickconnect/poll").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], "expired");
}

// Nobody authenticates to initiate, so the pending codes are bounded, and the
// bound REFUSES rather than evicting: evicting would let whoever asks most often
// decide whose code silently stops working. A device that is refused says so and
// the person tries again, which is the better failure by a distance.
#[tokio::test]
async fn quick_connect_refuses_a_new_code_rather_than_evicting_a_waiting_one() {
    let t = test_app();
    let first = initiate(&t, None).await;

    // Counted rather than compared against the constant, so the ceiling can
    // move without this test lying about what it proved.
    let mut refused = StatusCode::OK;
    for _ in 0..1000 {
        refused = t.signed_out().post(INITIATE, None).await.0;
        if refused != StatusCode::OK {
            break;
        }
    }

    assert_eq!(refused, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(poll(&t, &first).await["status"], json!("pending"));
}

#[tokio::test]
async fn quick_connect_initiate_falls_back_to_the_public_url_setting() {
    let t = test_app();
    // Without KROMA_WEB_URL, the admin "Remote access" public URL feeds the QR
    // (trailing slash trimmed) so a tunnel install still gets a scannable link.
    store_settings(&t, &[("remoteUrl", json!("https://kroma.example.com/"))]);

    let issued = initiate(&t, None).await;

    let code = issued["code"].as_str().expect("code");
    let scanned = format!("https://kroma.example.com/connect?code={code}");
    assert_eq!(issued["authorizeUrl"], json!(scanned));
}

#[tokio::test]
async fn quick_connect_authorize_then_poll_hands_the_device_a_session() {
    let t = test_app();
    let issued = initiate(&t, None).await;

    let approved = approve(&t, &issued).await;
    let collected = poll(&t, &issued).await;

    assert_eq!(approved, StatusCode::NO_CONTENT);
    assert_eq!(collected["status"], json!("authorized"));
    assert!(collected["token"].is_string() && collected["accessToken"].is_string());
    assert_eq!(collected["user"]["id"], json!(t.user_id));
}

#[tokio::test]
async fn quick_connect_rotating_revokes_the_previous_code_approved_or_not() {
    let t = test_app();

    for approved in [false, true] {
        let first = initiate(&t, None).await;
        if approved {
            assert_eq!(approve(&t, &first).await, StatusCode::NO_CONTENT);
        }

        let second = initiate(&t, Some(json!({ "prevSecret": first["secret"] }))).await;

        assert_eq!(poll(&t, &first).await["status"], json!("expired"));
        assert_eq!(poll(&t, &second).await["status"], json!("pending"));
    }
}

#[tokio::test]
async fn quick_connect_authorize_rejects_an_unknown_code_and_requires_auth() {
    let t = test_app();
    let code = json!({ "code": "ABCDEF" });

    let unknown = approve(&t, &code).await;
    let (by_nobody, _) = t
        .signed_out()
        .post("/api/auth/quickconnect/authorize", code)
        .await;

    assert_eq!(unknown, StatusCode::NOT_FOUND);
    assert_eq!(by_nobody, StatusCode::UNAUTHORIZED);
}

async fn initiate_from(t: &TestApp, ip: &str) -> StatusCode {
    let from = [("x-forwarded-for", ip)];
    raw(&t.app, "POST", INITIATE, None, None, &from).await.0
}

#[tokio::test]
async fn one_network_cannot_keep_every_other_device_from_a_code() {
    let t = test_app();
    for _ in 0..16 {
        initiate_from(&t, "203.0.113.50").await;
    }

    let flooded = initiate_from(&t, "203.0.113.50").await;
    let elsewhere = initiate_from(&t, "198.51.100.9").await;

    assert_eq!(flooded, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(elsewhere, StatusCode::OK);
}
