//! `POST /api/push/subscribe` agreeing with a device on the key its pushes are
//! sealed with.

use axum::http::StatusCode;
use kroma_seal::testing::Client;
use serde_json::{json, Value};

use crate::api::test_support::{get, seed_session, send, test_app, TestApp};

fn member(t: &TestApp) -> String {
    seed_session(&t.state, "ana@test.dev", "ana", &[]).1
}

fn registration(offer: Option<&str>) -> Value {
    let mut body = json!({ "transport": "relay", "endpoint": "v1.GRANT", "device": "iPhone" });
    if let Some(offer) = offer {
        body["sealOffer"] = json!(offer);
    }
    body
}

async fn subscribe(t: &TestApp, session: &str, body: Value) -> (StatusCode, Value) {
    send(&t.app, "POST", "/api/push/subscribe", Some(session), Some(body)).await
}

fn stored_key(t: &TestApp) -> Option<String> {
    let conn = t.state.db.get().unwrap();
    kroma_db::push_subs::find_by_endpoint(&conn, "v1.GRANT")
        .unwrap()
        .unwrap()
        .seal_key
}

#[tokio::test]
async fn a_phone_that_offers_a_key_ends_up_holding_the_one_the_server_kept() {
    let t = test_app();
    let ana = member(&t);
    let phone = Client::default();

    let (status, answer) = subscribe(&t, &ana, registration(Some(&phone.offer()))).await;

    let key = phone.accept(answer["sealAnswer"].as_str().unwrap());
    assert_eq!(status, StatusCode::OK);
    assert_eq!(stored_key(&t), Some(key.to_stored()));
}

#[tokio::test]
async fn an_app_from_before_seals_registers_as_it_always_did() {
    let t = test_app();
    let ana = member(&t);
    subscribe(&t, &ana, registration(Some(&Client::default().offer()))).await;

    let (status, _) = subscribe(&t, &ana, registration(None)).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(stored_key(&t), None);
}

#[tokio::test]
async fn a_device_registered_with_its_raw_token_is_not_offered_a_seal() {
    let t = test_app();
    let ana = member(&t);
    let mut raw_token = registration(Some(&Client::default().offer()));
    raw_token["transport"] = json!("apns");

    let (status, _) = subscribe(&t, &ana, raw_token).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(stored_key(&t), None);
}

#[tokio::test]
async fn an_offer_that_is_no_key_registers_nothing() {
    let t = test_app();
    let ana = member(&t);

    let (status, body) = subscribe(&t, &ana, registration(Some("AAAA"))).await;

    let (_, key) = get(&t.app, "/api/push/key", Some(&ana)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], json!("error.pushBadEndpoint"));
    assert_eq!(key["subscribed"], json!(false));
}

async fn seal(t: &TestApp, session: &str, offer: Option<String>) -> (StatusCode, Value) {
    let body = json!({ "endpoint": "v1.GRANT", "sealOffer": offer });
    send(&t.app, "POST", "/api/push/seal", Some(session), Some(body)).await
}

#[tokio::test]
async fn a_phone_registered_before_seals_agrees_on_a_key_without_registering_again() {
    let t = test_app();
    let ana = member(&t);
    let phone = Client::default();
    subscribe(&t, &ana, registration(None)).await;

    let (status, answer) = seal(&t, &ana, Some(phone.offer())).await;

    let key = phone.accept(answer["sealAnswer"].as_str().unwrap());
    assert_eq!(status, StatusCode::OK);
    assert_eq!(stored_key(&t), Some(key.to_stored()));
}

#[tokio::test]
async fn a_phone_that_could_not_keep_its_key_takes_it_back() {
    let t = test_app();
    let ana = member(&t);
    subscribe(&t, &ana, registration(Some(&Client::default().offer()))).await;

    let (status, _) = seal(&t, &ana, None).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(stored_key(&t), None);
}

#[tokio::test]
async fn another_accounts_phone_cannot_be_sealed_against_it() {
    let t = test_app();
    let ana = member(&t);
    let (_, bo) = seed_session(&t.state, "bo@test.dev", "bo", &[]);
    subscribe(&t, &ana, registration(None)).await;

    let (status, _) = seal(&t, &bo, Some(Client::default().offer())).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(stored_key(&t), None);
}
