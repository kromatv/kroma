//! Integration tests for the credential-reset surface (`api/accounts/reset.rs`):
//! the sign-in screen's request, the reset page's check, and the redeem that
//! ends every session for the account.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{TestApp, raw, test_app};
use crate::db;
use crate::services::auth;

mod faults;

const FUTURE: i64 = 9_999_999_999;
const PAST: i64 = 1;

fn mint(t: &TestApp, token: &str, user_id: &str, code: &str, expires_at: i64) {
    db::create_reset(
        &t.state.db,
        token,
        user_id,
        &auth::hash_password(code),
        user_id,
        expires_at,
    )
    .expect("mint a reset");
}

async fn request(t: &TestApp, ip: &str, identifier: &str) -> StatusCode {
    let (status, _h, _b) = raw(
        &t.app,
        "POST",
        "/api/auth/reset-request",
        None,
        Some(json!({ "identifier": identifier })),
        &[("cf-connecting-ip", ip)],
    )
    .await;
    status
}

async fn redeem(t: &TestApp, token: &str, code: &str, password: &str) -> (StatusCode, String) {
    let (status, body) = t
        .signed_out()
        .post(
            "/api/auth/reset",
            json!({ "token": token, "code": code, "password": password }),
        )
        .await;
    (
        status,
        body["error"].as_str().unwrap_or_default().to_string(),
    )
}

#[tokio::test]
async fn a_request_answers_the_same_whether_or_not_the_account_exists() {
    let t = test_app();
    t.member("gwen");

    assert_eq!(
        request(&t, "10.1.0.1", "gwen@test.dev").await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        request(&t, "10.1.0.2", "ghost@test.dev").await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(request(&t, "10.1.0.3", "   ").await, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn a_matching_request_marks_the_member_until_the_owner_mints() {
    let t = test_app();
    let (uid, _) = t.member("may");

    request(&t, "10.1.1.1", "may").await;
    let (status, body) = t.owner().get("/api/admin/users").await;
    assert_eq!(status, StatusCode::OK);
    let marked = |b: &serde_json::Value| {
        b["users"]
            .as_array()
            .expect("the member list")
            .iter()
            .find(|u| u["id"] == json!(uid))
            .expect("the member")["resetRequested"]
            == json!(true)
    };
    assert!(marked(&body));

    mint(&t, "minted", &uid, "CODE1234", FUTURE);
    let (_, body) = t.owner().get("/api/admin/users").await;
    assert!(!marked(&body));
}

#[tokio::test]
async fn a_source_that_keeps_asking_is_throttled() {
    let t = test_app();

    for _ in 0..5 {
        assert_eq!(
            request(&t, "10.1.2.1", "ghost@test.dev").await,
            StatusCode::NO_CONTENT
        );
    }
    assert_eq!(
        request(&t, "10.1.2.1", "ghost@test.dev").await,
        StatusCode::TOO_MANY_REQUESTS
    );
}

#[tokio::test]
async fn the_check_greets_the_user_by_name_only_while_the_link_is_good() {
    let t = test_app();
    let (uid, _) = t.member("ben");
    let (other, _) = t.member("cal");
    mint(&t, "good", &uid, "CODE1234", FUTURE);
    mint(&t, "stale", &other, "CODE1234", PAST);

    let (status, body) = t.signed_out().get("/api/auth/reset/good").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["valid"], json!(true));
    assert_eq!(body["username"], json!("ben"));

    let (_, body) = t.signed_out().get("/api/auth/reset/stale").await;
    assert_eq!(body["valid"], json!(false));
    assert_eq!(body["username"], json!(null));

    let (_, body) = t.signed_out().get("/api/auth/reset/never-minted").await;
    assert_eq!(body["valid"], json!(false));
}

#[tokio::test]
async fn the_check_reports_a_locked_link_as_invalid() {
    let t = test_app();
    let (uid, _) = t.member("kate");
    mint(&t, "locked", &uid, "CODE1234", FUTURE);
    t.sql(&format!(
        "UPDATE credential_resets SET attempts = {} WHERE token = 'locked'",
        db::MAX_RESET_ATTEMPTS
    ));

    let (_, body) = t.signed_out().get("/api/auth/reset/locked").await;
    assert_eq!(body["valid"], json!(false));
}

#[tokio::test]
async fn a_redeem_needs_the_code_the_owner_read_out() {
    let t = test_app();
    let (uid, _) = t.member_with("otto", "old-password");
    mint(&t, "tok", &uid, "CODE1234", FUTURE);

    let (status, error) = redeem(&t, "tok", "WRONG123", "a-new-password").await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(!error.is_empty());
    assert_eq!(
        db::get_reset(&t.state.db, "tok")
            .expect("read the reset")
            .expect("the reset")
            .attempts,
        1
    );

    let (status, _) = redeem(&t, "tok", "CODE1234", "a-new-password").await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn a_completed_reset_sets_the_password_and_ends_every_session() {
    let t = test_app();
    let (uid, session) = t.member_with("nick", "old-password");
    mint(&t, "tok", &uid, "CODE1234", FUTURE);

    let (status, _) = redeem(&t, "tok", "CODE1234", "a-new-password").await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = t.signed_in(&session).get("/api/auth/me/sessions").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _h, body) = raw(
        &t.app,
        "POST",
        "/api/auth/login",
        None,
        Some(json!({ "email": "nick@test.dev", "password": "a-new-password" })),
        &[("cf-connecting-ip", "10.1.3.1")],
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["token"].is_string());
}

#[tokio::test]
async fn a_redeem_refuses_a_short_password_an_unknown_link_and_a_stale_one() {
    let t = test_app();
    let (uid, _) = t.member("sam");
    mint(&t, "stale", &uid, "CODE1234", PAST);

    for (token, code, password) in [
        ("stale", "CODE1234", "short"),
        ("never-minted", "CODE1234", "a-new-password"),
        ("stale", "CODE1234", "a-new-password"),
    ] {
        let (status, error) = redeem(&t, token, code, password).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert!(!error.is_empty());
    }
}

#[tokio::test]
async fn a_new_password_holds_at_least_eight_characters() {
    let t = test_app();
    let (uid, _) = t.member("nora");
    mint(&t, "tok", &uid, "CODE1234", FUTURE);

    let (seven, _) = redeem(&t, "tok", "CODE1234", "1234567").await;
    let (eight, _) = redeem(&t, "tok", "CODE1234", "12345678").await;

    assert_eq!(seven, StatusCode::BAD_REQUEST);
    assert_eq!(eight, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn a_used_link_cannot_be_redeemed_twice() {
    let t = test_app();
    let (uid, _) = t.member_with("vic", "old-password");
    mint(&t, "tok", &uid, "CODE1234", FUTURE);

    assert_eq!(
        redeem(&t, "tok", "CODE1234", "a-new-password").await.0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        redeem(&t, "tok", "CODE1234", "another-password").await.0,
        StatusCode::BAD_REQUEST
    );
}

#[tokio::test]
async fn five_wrong_codes_lock_the_link_for_good() {
    let t = test_app();
    let (uid, _) = t.member_with("lin", "old-password");
    mint(&t, "tok", &uid, "CODE1234", FUTURE);

    for _ in 0..db::MAX_RESET_ATTEMPTS {
        assert_eq!(
            redeem(&t, "tok", "WRONG123", "a-new-password").await.0,
            StatusCode::BAD_REQUEST
        );
    }

    let (status, error) = redeem(&t, "tok", "CODE1234", "a-new-password").await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(!error.is_empty());
}
