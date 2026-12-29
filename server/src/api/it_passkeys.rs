use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{raw, test_app, SoftPasskey, TestApp, PASSKEY_ORIGIN};

const KEYS: &str = "/api/auth/me/passkeys";
const REGISTER: &str = "/api/auth/me/passkeys/register";
const AUTHENTICATE: &str = "/api/auth/passkeys/authenticate";

type Answered = (StatusCode, Value);

async fn post(t: &TestApp, uri: &str, token: Option<&str>, body: Value) -> Answered {
    let headers = [("origin", PASSKEY_ORIGIN)];
    let (status, _, answer) = raw(&t.app, "POST", uri, token, Some(body), &headers).await;
    (status, answer)
}

async fn start(t: &TestApp, ceremony: &str, token: Option<&str>) -> Value {
    let uri = format!("{ceremony}/start");
    post(t, &uri, token, json!({})).await.1
}

async fn finish_registration(t: &TestApp, token: &str, body: Value) -> Answered {
    let uri = format!("{REGISTER}/finish");
    post(t, &uri, Some(token), body).await
}

async fn attest(t: &TestApp, token: &str, (started, answered): (&Value, &Value)) -> Answered {
    let passkey = SoftPasskey::for_account(&started["options"]);
    let credential = passkey.attest(&answered["options"]);
    let body = json!({ "ceremonyId": started["ceremonyId"], "credential": credential });
    finish_registration(t, token, body).await
}

async fn finish_sign_in(t: &TestApp, started: &Value, credential: Value) -> Answered {
    let uri = format!("{AUTHENTICATE}/finish");
    let body = json!({ "ceremonyId": started["ceremonyId"], "credential": credential });
    post(t, &uri, None, body).await
}

fn nobody_started(mut ceremony: Value) -> Value {
    ceremony["ceremonyId"] = json!("made-up");
    ceremony
}

async fn register(t: &TestApp, token: &str, name: &str) -> (SoftPasskey, StatusCode, Value) {
    let started = start(t, REGISTER, Some(token)).await;
    let passkey = SoftPasskey::for_account(&started["options"]);
    let credential = passkey.attest(&started["options"]);
    let body =
        json!({ "ceremonyId": started["ceremonyId"], "name": name, "credential": credential });
    let (status, kept) = finish_registration(t, token, body).await;
    (passkey, status, kept)
}

async fn sign_in(t: &TestApp, passkey: &SoftPasskey) -> Answered {
    let started = start(t, AUTHENTICATE, None).await;
    let credential = passkey.assert(&started["options"]);
    finish_sign_in(t, &started, credential).await
}

fn keyholder(t: &TestApp) -> String {
    t.member_with("keyholder", "a long password").1
}

#[tokio::test]
async fn registration_asks_any_manager_for_a_credential_the_usernameless_sign_in_can_find() {
    let t = test_app();
    let token = keyholder(&t);

    let started = start(&t, REGISTER, Some(&token)).await;

    let options = &started["options"]["publicKey"];
    let wanted = &options["authenticatorSelection"];
    assert_eq!(wanted["residentKey"], "required");
    assert_eq!(wanted["requireResidentKey"], true);
    assert_eq!(wanted.get("authenticatorAttachment"), None);
    assert_eq!(options["attestation"], "none");
    assert_eq!(options.get("hints"), None);
}

#[tokio::test]
async fn a_registered_passkey_signs_its_account_in() {
    let t = test_app();
    let token = keyholder(&t);
    let (passkey, registered, _) = register(&t, &token, "Phone").await;

    let (status, session) = sign_in(&t, &passkey).await;

    assert_eq!((registered, status), (StatusCode::OK, StatusCode::OK));
    assert_eq!(session["user"]["username"], "keyholder");
    let token = session["token"].as_str().expect("a session");
    let (me, _) = t.signed_in(token).get("/api/auth/me").await;
    assert_eq!(me, StatusCode::OK);
}

#[tokio::test]
async fn a_passkey_says_when_it_last_signed_someone_in() {
    let t = test_app();
    let token = keyholder(&t);
    let (passkey, _, kept) = register(&t, &token, "Phone").await;

    sign_in(&t, &passkey).await;

    let (_, listed) = t.signed_in(&token).get(KEYS).await;
    assert_eq!(kept["lastUsed"], Value::Null);
    assert!(listed[0]["lastUsed"].is_string(), "{listed}");
}

#[tokio::test]
async fn a_passkey_keeps_the_name_typed_for_it_and_gets_one_when_none_was() {
    let t = test_app();
    let token = keyholder(&t);

    let (_, _, named) = register(&t, &token, "  Phone  ").await;
    let (_, _, unnamed) = register(&t, &token, "   ").await;

    assert_eq!(named["name"], "Phone");
    assert_ne!(unnamed["name"], "");
    assert_ne!(unnamed["name"], "   ");
}

#[tokio::test]
async fn a_passkey_is_removed_once_and_by_its_own_account() {
    let t = test_app();
    let token = keyholder(&t);
    let (_, _, kept) = register(&t, &token, "Phone").await;
    let uri = format!("{KEYS}/{}", kept["id"].as_str().expect("an id"));

    let (stranger, _) = t.owner().delete(&uri).await;
    let (removed, _) = t.signed_in(&token).delete(&uri).await;
    let (again, answer) = t.signed_in(&token).delete(&uri).await;

    assert_eq!(stranger, StatusCode::NOT_FOUND);
    assert_eq!(removed, StatusCode::NO_CONTENT);
    assert_eq!(again, StatusCode::NOT_FOUND);
    assert_eq!(answer["code"], "passkey.notFound");
}

#[tokio::test]
async fn the_passkey_that_is_an_accounts_last_way_in_stays() {
    let t = test_app();
    let token = keyholder(&t);
    let (_, _, kept) = register(&t, &token, "Phone").await;
    t.sql("UPDATE users SET password_hash = '' WHERE username = 'keyholder'");
    let uri = format!("{KEYS}/{}", kept["id"].as_str().expect("an id"));

    let (status, answer) = t.signed_in(&token).delete(&uri).await;

    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(answer["code"], "sso.lastWayIn");
}

#[tokio::test]
async fn a_registration_belongs_to_the_account_that_started_it() {
    let t = test_app();
    let token = keyholder(&t);
    let started = start(&t, REGISTER, Some(&token)).await;

    let (status, answer) = attest(&t, &t.token, (&started, &started)).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(answer["code"], "passkey.ceremonyExpired");
}

#[tokio::test]
async fn a_registration_nobody_started_is_refused() {
    let t = test_app();
    let token = keyholder(&t);
    let made_up = nobody_started(start(&t, REGISTER, Some(&token)).await);

    let (status, answer) = attest(&t, &token, (&made_up, &made_up)).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["code"], "passkey.ceremonyExpired");
}

#[tokio::test]
async fn a_registration_that_answers_another_challenge_is_refused() {
    let t = test_app();
    let token = keyholder(&t);
    let started = start(&t, REGISTER, Some(&token)).await;
    let other = start(&t, REGISTER, Some(&token)).await;

    let (status, answer) = attest(&t, &token, (&started, &other)).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["code"], "passkey.registerFailed");
}

#[tokio::test]
async fn a_sign_in_nobody_started_is_refused() {
    let t = test_app();
    let (passkey, _, _) = register(&t, &keyholder(&t), "Phone").await;
    let made_up = nobody_started(start(&t, AUTHENTICATE, None).await);
    let credential = passkey.assert(&made_up["options"]);

    let (status, answer) = finish_sign_in(&t, &made_up, credential).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["code"], "passkey.ceremonyExpired");
}

#[tokio::test]
async fn a_sign_in_that_answers_another_challenge_is_refused() {
    let t = test_app();
    let (passkey, _, _) = register(&t, &keyholder(&t), "Phone").await;
    let started = start(&t, AUTHENTICATE, None).await;
    let other = start(&t, AUTHENTICATE, None).await;
    let credential = passkey.assert(&other["options"]);

    let (status, answer) = finish_sign_in(&t, &started, credential).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(answer["code"], "passkey.authFailed");
}

#[tokio::test]
async fn a_sign_in_that_names_no_account_is_refused() {
    let t = test_app();
    let (passkey, _, _) = register(&t, &keyholder(&t), "Phone").await;
    let started = start(&t, AUTHENTICATE, None).await;
    let mut credential = passkey.assert(&started["options"]);
    credential["response"]["userHandle"] = Value::Null;

    let (status, answer) = finish_sign_in(&t, &started, credential).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(answer["code"], "passkey.authFailed");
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
    assert_eq!(answer["code"], "passkey.authFailed");
}
