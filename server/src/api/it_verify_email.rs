//! Integration tests for address verification (`api/accounts/verify_email.rs`)
//! and the two links the owner mints from the member editor
//! (`api/admin/users/links.rs`): what they return, who may ask, and how a send
//! failure still leaves the owner something to copy.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{store_settings, test_app, TestApp};
use crate::db;

const FUTURE: i64 = 9_999_999_999;
const PAST: i64 = 1;

fn mint(t: &TestApp, token: &str, user_id: &str, email: &str, expires_at: i64) {
    db::create_verification(&t.state.db, token, user_id, email, user_id, expires_at)
        .expect("mint a verification");
}

async fn confirm(t: &TestApp, token: &str) -> StatusCode {
    t.signed_out()
        .post("/api/auth/verify-email", json!({ "token": token }))
        .await
        .0
}

#[tokio::test]
async fn the_check_greets_the_user_only_while_the_link_still_holds() {
    let t = test_app();
    let (uid, _) = t.member("iris");
    let (stale_uid, _) = t.member("jo");
    mint(&t, "good", &uid, "iris@test.dev", FUTURE);
    mint(&t, "stale", &stale_uid, "jo@test.dev", PAST);

    let (status, body) = t.signed_out().get("/api/auth/verify-email/good").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["valid"], json!(true));
    assert_eq!(body["username"], json!("iris"));

    let (_, body) = t.signed_out().get("/api/auth/verify-email/stale").await;
    assert_eq!(body["valid"], json!(false));

    let (_, body) = t
        .signed_out()
        .get("/api/auth/verify-email/never-minted")
        .await;
    assert_eq!(body["valid"], json!(false));
    assert_eq!(body["username"], json!(null));
}

#[tokio::test]
async fn a_link_minted_for_an_address_the_account_has_since_left_verifies_nothing() {
    let t = test_app();
    let (uid, _) = t.member("ada");
    mint(&t, "tok", &uid, "ada@test.dev", FUTURE);
    db::set_user_email(&t.state.db, &uid, "elsewhere@test.dev").expect("move the address");

    let (_, body) = t.signed_out().get("/api/auth/verify-email/tok").await;
    assert_eq!(body["valid"], json!(false));
    assert_eq!(confirm(&t, "tok").await, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_link_whose_account_is_gone_verifies_nothing() {
    let t = test_app();
    let (uid, _) = t.member("eve");
    mint(&t, "tok", &uid, "eve@test.dev", FUTURE);
    db::delete_user(&t.state.db, &uid).expect("remove the account");

    let (_, body) = t.signed_out().get("/api/auth/verify-email/tok").await;
    assert_eq!(body["valid"], json!(false));
}

#[tokio::test]
async fn confirming_marks_the_address_verified_once_and_only_once() {
    let t = test_app();
    let (uid, _) = t.member("hal");
    mint(&t, "tok", &uid, "hal@test.dev", FUTURE);

    assert_eq!(confirm(&t, "tok").await, StatusCode::NO_CONTENT);
    let (_, body) = t.owner().get("/api/admin/users").await;
    let row = body["users"]
        .as_array()
        .expect("the member list")
        .iter()
        .find(|u| u["id"] == json!(uid))
        .expect("the member")
        .clone();
    assert_eq!(row["emailVerified"], json!(true));

    assert_eq!(confirm(&t, "tok").await, StatusCode::BAD_REQUEST);
    assert_eq!(confirm(&t, "never-minted").await, StatusCode::BAD_REQUEST);
}

fn choose_relay(t: &TestApp) {
    store_settings(
        t,
        &[
            ("emailDelivery", json!("relay")),
            ("remoteUrl", json!("https://kroma.test")),
        ],
    );
}

#[tokio::test]
async fn on_the_relay_an_unreachable_relay_leaves_the_owner_the_reset_link() {
    let t = test_app();
    choose_relay(&t);
    let (uid, _) = t.member("max");

    let (status, body) = t
        .owner()
        .post(&format!("/api/admin/users/{uid}/reset"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!("manual"));
    assert!(body["url"]
        .as_str()
        .expect("a link")
        .starts_with("https://kroma.test/reset?token="));
}

#[tokio::test]
async fn on_the_relay_a_verification_asks_the_mailbox_and_an_unreachable_relay_leaves_the_link() {
    let t = test_app();
    choose_relay(&t);
    let (uid, _) = t.member("nia");

    let (status, body) = t
        .owner()
        .post(&format!("/api/admin/users/{uid}/email-verification"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!("manual"));
    let token = body["token"].as_str().expect("a token");
    let (_, check) = t
        .signed_out()
        .get(&format!("/api/auth/verify-email/{token}"))
        .await;
    assert_eq!(check["valid"], json!(true));
}

#[tokio::test]
async fn the_relay_challenge_is_answered_with_a_signature_under_this_servers_key() {
    let t = test_app();

    let (status, body) = t.signed_out().get("/api/auth/config").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body.get("mailRelayUrl").is_none());
    assert!(body["serverName"].is_string());

    let (status, body) = t
        .signed_out()
        .get("/api/mail/relay-challenge?nonce=abc-DEF_123")
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["nonce"], json!("abc-DEF_123"));
    assert_eq!(body["signature"].as_str().expect("a signature").len(), 86);

    let (status, _) = t.signed_out().get("/api/mail/relay-challenge?nonce=").await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let (status, _) = t
        .signed_out()
        .get("/api/mail/relay-challenge?nonce=a%20b")
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    choose_relay(&t);
    let (_, body) = t.signed_out().get("/api/auth/config").await;
    assert_eq!(body["mailRelayUrl"], json!("http://127.0.0.1:1"));
}

#[tokio::test]
async fn a_bare_get_never_consumes_the_link() {
    let t = test_app();
    let (uid, _) = t.member("ivy");
    mint(&t, "tok", &uid, "ivy@test.dev", FUTURE);

    t.signed_out().get("/api/auth/verify-email/tok").await;

    assert!(db::get_verification(&t.state.db, "tok")
        .expect("read the verification")
        .expect("the verification")
        .used_at
        .is_none());
    assert_eq!(confirm(&t, "tok").await, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn minting_a_reset_returns_a_code_and_a_link_the_owner_can_carry() {
    let t = test_app();
    let (uid, _) = t.member("lee");

    let (status, body) = t
        .owner()
        .post(&format!("/api/admin/users/{uid}/reset"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!("manual"));
    assert_eq!(body["url"], json!(null));
    assert_eq!(body["code"].as_str().expect("a code").len(), 8);
    assert!(body["expiresAt"].as_i64().expect("an expiry") > 0);

    let token = body["token"].as_str().expect("a token");
    let (_, check) = t
        .signed_out()
        .get(&format!("/api/auth/reset/{token}"))
        .await;
    assert_eq!(check["valid"], json!(true));
    assert_eq!(check["username"], json!("lee"));
}

#[tokio::test]
async fn minting_a_verification_returns_a_link_and_no_code() {
    let t = test_app();
    let (uid, _) = t.member("moe");

    let (status, body) = t
        .owner()
        .post(&format!("/api/admin/users/{uid}/email-verification"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!("manual"));
    assert_eq!(body["code"], json!(null));

    let token = body["token"].as_str().expect("a token");
    assert_eq!(confirm(&t, token).await, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn a_mint_builds_its_link_from_the_public_url_when_one_is_known() {
    let t = test_app();
    let (uid, _) = t.member("nan");
    store_settings(&t, &[("remoteUrl", json!("https://home.example"))]);

    let (_, reset) = t
        .owner()
        .post(&format!("/api/admin/users/{uid}/reset"), None)
        .await;
    assert!(reset["url"]
        .as_str()
        .expect("a url")
        .starts_with("https://home.example/reset?token="));

    let (_, verify) = t
        .owner()
        .post(&format!("/api/admin/users/{uid}/email-verification"), None)
        .await;
    assert!(verify["url"]
        .as_str()
        .expect("a url")
        .starts_with("https://home.example/verify-email?token="));
}

#[tokio::test]
async fn minting_for_an_account_that_is_not_there_is_a_404() {
    let t = test_app();

    for path in ["reset", "email-verification", "pin"] {
        let method = if path == "pin" { "DELETE" } else { "POST" };
        let (status, _) = t
            .owner()
            .send(method, &format!("/api/admin/users/ghost/{path}"), None)
            .await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
    }
}

#[tokio::test]
async fn a_member_without_the_manage_right_cannot_mint_anything() {
    let t = test_app();
    let (uid, viewer) = t.member("pat");

    for path in ["reset", "email-verification"] {
        let (status, _) = t
            .signed_in(&viewer)
            .post(&format!("/api/admin/users/{uid}/{path}"), None)
            .await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{path}");
    }
}
