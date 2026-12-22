use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{
    get, raw, seed_session, test_app, SoftPasskey, TestApp, PASSKEY_ORIGIN,
};
use crate::model::Permission;

const REGISTER: &str = "/api/auth/me/passkeys/register";
const AUTHENTICATE: &str = "/api/auth/passkeys/authenticate";

async fn start_registration() -> (StatusCode, Value) {
    let t = test_app();
    let (_uid, token) = seed_session(
        &t.state,
        "keys@test.dev",
        "keyholder",
        &[Permission::Playback],
    );
    let (status, _, body) = raw(
        &t.app,
        "POST",
        &format!("{REGISTER}/start"),
        Some(&token),
        None,
        &[("origin", PASSKEY_ORIGIN)],
    )
    .await;
    (status, body["options"]["publicKey"].clone())
}

#[tokio::test]
async fn registration_requires_a_credential_the_usernameless_sign_in_can_find() {
    let (status, options) = start_registration().await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        options["authenticatorSelection"]["residentKey"],
        json!("required")
    );
    assert_eq!(
        options["authenticatorSelection"]["requireResidentKey"],
        json!(true)
    );
}

#[tokio::test]
async fn registration_accepts_a_passkey_from_any_manager() {
    let (status, options) = start_registration().await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(options["attestation"], json!("none"));
    assert_eq!(
        options["authenticatorSelection"].get("authenticatorAttachment"),
        None
    );
    assert_eq!(options.get("hints"), None);
}

async fn post(t: &TestApp, uri: &str, token: Option<&str>, body: Value) -> (StatusCode, Value) {
    let headers = [("origin", PASSKEY_ORIGIN)];
    let (status, _, answer) = raw(&t.app, "POST", uri, token, Some(body), &headers).await;
    (status, answer)
}

async fn start(t: &TestApp, ceremony: &str, token: Option<&str>) -> Value {
    post(t, &format!("{ceremony}/start"), token, json!({}))
        .await
        .1
}

async fn register(t: &TestApp, token: &str, name: &str) -> (SoftPasskey, StatusCode, Value) {
    let started = start(t, REGISTER, Some(token)).await;
    let passkey = SoftPasskey::for_account(&started["options"]);
    let (status, kept) = post(
        t,
        &format!("{REGISTER}/finish"),
        Some(token),
        json!({
            "ceremonyId": started["ceremonyId"],
            "name": name,
            "credential": passkey.attest(&started["options"]),
        }),
    )
    .await;
    (passkey, status, kept)
}

async fn sign_in(t: &TestApp, passkey: &SoftPasskey) -> (StatusCode, Value) {
    let started = start(t, AUTHENTICATE, None).await;
    post(
        t,
        &format!("{AUTHENTICATE}/finish"),
        None,
        json!({
            "ceremonyId": started["ceremonyId"],
            "credential": passkey.assert(&started["options"]),
        }),
    )
    .await
}

fn keyholder(t: &TestApp) -> String {
    seed_session(
        &t.state,
        "keys@test.dev",
        "keyholder",
        &[Permission::Playback],
    )
    .1
}

#[tokio::test]
async fn a_registered_passkey_signs_its_account_in() {
    let t = test_app();
    let token = keyholder(&t);
    let (passkey, registered, _) = register(&t, &token, "Phone").await;

    let (status, session) = sign_in(&t, &passkey).await;

    assert_eq!(registered, StatusCode::OK);
    assert_eq!(status, StatusCode::OK, "{session}");
    assert_eq!(session["user"]["username"], json!("keyholder"));
    let (me, _) = get(&t.app, "/api/auth/me", session["token"].as_str()).await;
    assert_eq!(me, StatusCode::OK);
}

#[tokio::test]
async fn a_passkey_says_when_it_last_signed_someone_in() {
    let t = test_app();
    let token = keyholder(&t);
    let (passkey, _, kept) = register(&t, &token, "Phone").await;

    sign_in(&t, &passkey).await;

    let (_, listed) = get(&t.app, "/api/auth/me/passkeys", Some(&token)).await;
    assert_eq!(kept["lastUsed"], Value::Null);
    assert!(listed.to_string().contains("\"lastUsed\":\""), "{listed}");
}

#[tokio::test]
async fn a_passkey_keeps_the_name_typed_for_it_and_gets_one_when_none_was() {
    let t = test_app();
    let token = keyholder(&t);

    let (_, _, named) = register(&t, &token, "  Phone  ").await;
    let (_, _, unnamed) = register(&t, &token, "   ").await;

    assert_eq!(named["name"], json!("Phone"));
    assert_ne!(unnamed["name"], json!(""));
    assert_ne!(unnamed["name"], json!("   "));
}

#[tokio::test]
async fn a_registration_belongs_to_the_account_that_started_it() {
    let t = test_app();
    let token = keyholder(&t);
    let started = start(&t, REGISTER, Some(&token)).await;
    let passkey = SoftPasskey::for_account(&started["options"]);

    let (status, answer) = post(
        &t,
        &format!("{REGISTER}/finish"),
        Some(&t.token),
        json!({
            "ceremonyId": started["ceremonyId"],
            "credential": passkey.attest(&started["options"]),
        }),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(answer["code"], json!("passkey.ceremonyExpired"));
}

#[tokio::test]
async fn a_registration_nobody_started_is_refused() {
    let t = test_app();
    let token = keyholder(&t);
    let started = start(&t, REGISTER, Some(&token)).await;
    let passkey = SoftPasskey::for_account(&started["options"]);

    let (status, answer) = post(
        &t,
        &format!("{REGISTER}/finish"),
        Some(&token),
        json!({ "ceremonyId": "made-up", "credential": passkey.attest(&started["options"]) }),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["code"], json!("passkey.ceremonyExpired"));
}

#[tokio::test]
async fn a_registration_that_answers_another_challenge_is_refused() {
    let t = test_app();
    let token = keyholder(&t);
    let started = start(&t, REGISTER, Some(&token)).await;
    let other = start(&t, REGISTER, Some(&token)).await;
    let passkey = SoftPasskey::for_account(&started["options"]);

    let (status, answer) = post(
        &t,
        &format!("{REGISTER}/finish"),
        Some(&token),
        json!({
            "ceremonyId": started["ceremonyId"],
            "credential": passkey.attest(&other["options"]),
        }),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["code"], json!("passkey.registerFailed"));
}

#[tokio::test]
async fn a_sign_in_nobody_started_is_refused() {
    let t = test_app();
    let token = keyholder(&t);
    let (passkey, _, _) = register(&t, &token, "Phone").await;
    let started = start(&t, AUTHENTICATE, None).await;

    let (status, answer) = post(
        &t,
        &format!("{AUTHENTICATE}/finish"),
        None,
        json!({ "ceremonyId": "made-up", "credential": passkey.assert(&started["options"]) }),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["code"], json!("passkey.ceremonyExpired"));
}

#[tokio::test]
async fn a_sign_in_that_answers_another_challenge_is_refused() {
    let t = test_app();
    let token = keyholder(&t);
    let (passkey, _, _) = register(&t, &token, "Phone").await;
    let started = start(&t, AUTHENTICATE, None).await;
    let other = start(&t, AUTHENTICATE, None).await;

    let (status, answer) = post(
        &t,
        &format!("{AUTHENTICATE}/finish"),
        None,
        json!({
            "ceremonyId": started["ceremonyId"],
            "credential": passkey.assert(&other["options"]),
        }),
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(answer["code"], json!("passkey.authFailed"));
}

#[tokio::test]
async fn a_passkey_this_server_never_registered_signs_nobody_in() {
    let t = test_app();
    let token = keyholder(&t);
    let started = start(&t, REGISTER, Some(&token)).await;
    let stranger = SoftPasskey::for_account(&started["options"]);

    let (without_any, _) = sign_in(&t, &stranger).await;
    register(&t, &token, "Phone").await;
    let (beside_another, answer) = sign_in(&t, &stranger).await;

    assert_eq!(without_any, StatusCode::UNAUTHORIZED);
    assert_eq!(beside_another, StatusCode::UNAUTHORIZED);
    assert_eq!(answer["code"], json!("passkey.authFailed"));
}
