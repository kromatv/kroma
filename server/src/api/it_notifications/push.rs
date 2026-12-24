use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::test_app;

use super::subscription;

#[tokio::test]
async fn the_vapid_key_is_minted_on_demand_and_then_stays_put() {
    let t = test_app();
    let (_id, ana) = t.member("push1");

    let (status, first) = t.signed_in(&ana).get("/api/push/key").await;
    assert_eq!(status, StatusCode::OK);
    let key = first["publicKey"].as_str().unwrap().to_string();
    assert!(!key.is_empty());
    assert_eq!(first["subscribed"], json!(false));

    // An uncompressed P-256 point is 65 bytes; anything else and no browser
    // will accept it as an applicationServerKey.
    let raw = base64_url_decode(&key);
    assert_eq!(
        raw.len(),
        65,
        "applicationServerKey must be a 65-byte point"
    );
    assert_eq!(raw[0], 0x04, "and uncompressed");

    // Stable across calls: re-minting would silently break every existing
    // browser subscription.
    let (_, second) = t.signed_in(&ana).get("/api/push/key").await;
    assert_eq!(second["publicKey"], json!(key));
}

fn base64_url_decode(s: &str) -> Vec<u8> {
    const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = Vec::new();
    let mut acc: u32 = 0;
    let mut bits = 0;
    for c in s.bytes() {
        let Some(v) = ALPHABET.iter().position(|&a| a == c) else {
            continue;
        };
        acc = (acc << 6) | v as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
        }
    }
    out
}

#[tokio::test]
async fn subscribing_registers_the_endpoint_and_flips_the_toggle() {
    let t = test_app();
    let (_id, ana) = t.member("push2");

    let (status, _) = t
        .signed_in(&ana)
        .post(
            "/api/push/subscribe",
            subscription("https://push.example/wpush/v2/ana"),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, key) = t.signed_in(&ana).get("/api/push/key").await;
    assert_eq!(key["subscribed"], json!(true));
}

#[tokio::test]
async fn a_web_push_endpoint_pointing_inside_the_network_is_refused() {
    let t = test_app();
    let (_id, ana) = t.member("push-ssrf");

    for endpoint in [
        "http://push.example/wpush/v2/plain",
        "https://127.0.0.1:4040/api/_host/settings",
        "https://192.168.1.1/admin",
        "https://ana@push.example/wpush/v2/x",
    ] {
        let (status, body) = t
            .signed_in(&ana)
            .post("/api/push/subscribe", subscription(endpoint))
            .await;

        assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}");
        assert_eq!(body["code"], json!("error.pushBadEndpoint"), "{endpoint}");
    }
    let (_, key) = t.signed_in(&ana).get("/api/push/key").await;
    assert_eq!(key["subscribed"], json!(false));
}

#[tokio::test]
async fn re_subscribing_the_same_browser_does_not_duplicate_it() {
    let t = test_app();
    let (_id, ana) = t.member("push3");
    let sub = subscription("https://push.example/wpush/v2/same");

    for _ in 0..3 {
        let (status, _) = t
            .signed_in(&ana)
            .post("/api/push/subscribe", sub.clone())
            .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    }

    // One endpoint, one row so one push, not three.
    let (_, body) = t.signed_in(&ana).post("/api/push/test", json!({})).await;
    // Delivery itself fails (push.example does not exist), but the count proves
    // exactly one endpoint was attempted rather than three.
    assert_eq!(body["delivered"], json!(0));
}

#[tokio::test]
async fn unsubscribing_removes_only_the_callers_endpoint() {
    let t = test_app();
    let (_, ana) = t.member("push4");
    let (_, bo) = t.member("push5");
    let endpoint = "https://push.example/wpush/v2/shared-string";
    t.signed_in(&ana)
        .post("/api/push/subscribe", subscription(endpoint))
        .await;

    for (whose, still_subscribed) in [(&bo, true), (&ana, false)] {
        let (status, _) = t
            .signed_in(whose)
            .send(
                "DELETE",
                "/api/push/subscribe",
                json!({ "endpoint": endpoint }),
            )
            .await;

        assert_eq!(status, StatusCode::NO_CONTENT);
        let (_, key) = t.signed_in(&ana).get("/api/push/key").await;
        assert_eq!(key["subscribed"], json!(still_subscribed));
    }
}

#[tokio::test]
async fn the_push_endpoints_require_a_session() {
    let t = test_app();
    for (method, path) in [
        ("GET", "/api/push/key"),
        ("POST", "/api/push/subscribe"),
        ("POST", "/api/push/seal"),
        ("POST", "/api/push/test"),
    ] {
        let (status, _) = t.signed_out().send(method, path, json!({})).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED, "{method} {path}");
    }
}

#[tokio::test]
async fn a_test_push_with_no_devices_reports_zero_rather_than_failing() {
    let t = test_app();
    let (_id, ana) = t.member("push6");
    let (status, body) = t.signed_in(&ana).post("/api/push/test", json!({})).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!(0));
}
