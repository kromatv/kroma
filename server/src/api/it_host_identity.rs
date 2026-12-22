//! Integration tests for the server's own key, as a module meets it at
//! `/_host/identity`: who may ask, what is signed, and what never comes out.

use axum::http::StatusCode;
use kroma_pass::{PublicKey, Purpose};
use serde_json::{Value, json};

use crate::api::test_support::{
    TestApp, get, installed_module, read_setting, send, test_app, write_settings,
};

const REMOTE: &str = "com.example.remote";
const DECLARED: &str = r#", "settings": { "read": ["remoteRelay", "serverKey"], "write": ["remoteRelay"] }"#;

async fn asked(t: &TestApp, token: &str) -> (StatusCode, Value) {
    get(&t.seam, "/api/_host/identity", Some(token)).await
}

async fn signed(t: &TestApp, token: &str, body: Value) -> (StatusCode, Value) {
    let path = "/api/_host/identity/sign";
    send(&t.seam, "POST", path, Some(token), Some(body)).await
}

#[tokio::test]
async fn the_module_that_writes_the_relay_setting_has_the_server_sign() {
    let t = test_app();
    let token = installed_module(&t, REMOTE, DECLARED);

    let (status, told) = asked(&t, &token).await;
    let (_, answer) = signed(&t, &token, json!({ "payload": "{\"ts\":1}" })).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer["key"], told["key"]);
    let key: PublicKey = told["key"].as_str().unwrap().parse().unwrap();
    let signature = answer["signature"].as_str().unwrap();
    let payload: &[&[u8]] = &[b"{\"ts\":1}"];
    assert!(key.verify(Purpose::Plus, payload, signature).is_ok());
    for other in [Purpose::Relay, Purpose::Usage, Purpose::Pass] {
        assert!(key.verify(other, payload, signature).is_err());
    }
}

#[tokio::test]
async fn a_module_that_does_not_and_a_stranger_get_neither_key_nor_signature() {
    let t = test_app();
    let token = installed_module(&t, REMOTE, r#", "settings": { "read": ["remoteRelay"] }"#);
    let payload = json!({ "payload": "{}" });

    for (token, refused) in [
        (token.as_str(), StatusCode::FORBIDDEN),
        ("nobody", StatusCode::UNAUTHORIZED),
    ] {
        assert_eq!(asked(&t, token).await.0, refused);
        assert_eq!(signed(&t, token, payload.clone()).await.0, refused);
    }
}

#[tokio::test]
async fn the_seed_is_withheld_from_a_module_that_declares_it() {
    let t = test_app();
    let token = installed_module(&t, REMOTE, DECLARED);

    let (status, told) = read_setting(&t, &token, "serverKey").await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    let seed = t.state.settings.get_str("serverKey", "");
    assert_eq!(seed.len(), 64);
    assert!(!told.to_string().contains(&seed));
}

#[tokio::test]
async fn the_relay_setting_is_kept_as_the_module_wrote_it() {
    let t = test_app();
    let token = installed_module(&t, REMOTE, DECLARED);
    let relay = json!({ "pass": "v1.a.b", "relays": [] });

    let (status, _) = write_settings(&t, &token, json!({ "remoteRelay": relay })).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(t.state.settings.get("remoteRelay"), relay);
}
