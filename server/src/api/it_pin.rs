//! Integration tests for the profile-PIN handlers (`src/api/pin.rs`): set /
//! rotate / clear (with the current-PIN guard) and verify. All DB-only; the
//! throttle those guesses feed is `lockout`.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{seed_session, test_app};
use crate::model::Permission;

mod lockout;

#[tokio::test]
async fn pin_set_verify_and_clear_flow() {
    let t = test_app();
    let (_uid, token) = seed_session(&t.state, "pin@test.dev", "pinner", &[Permission::Playback]);

    // A non-4-digit PIN is rejected.
    let (status, _) = t
        .signed_in(&token)
        .patch("/api/auth/me/pin", json!({ "pin": "12" }))
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // Setting a fresh PIN needs no `current`.
    let (status, body) = t
        .signed_in(&token)
        .patch("/api/auth/me/pin", json!({ "pin": "1234" }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["hasPin"], json!(true));

    // Verify: correct -> 204, wrong -> 401.
    let (status, _) = t
        .signed_in(&token)
        .post("/api/auth/pin/verify", json!({ "pin": "1234" }))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _) = t
        .signed_in(&token)
        .post("/api/auth/pin/verify", json!({ "pin": "0000" }))
        .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    // Rotating a set PIN without the current one is rejected.
    let (status, _) = t
        .signed_in(&token)
        .patch("/api/auth/me/pin", json!({ "pin": "5678" }))
        .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    // With the correct current it rotates.
    let (status, _) = t
        .signed_in(&token)
        .patch(
            "/api/auth/me/pin",
            json!({ "pin": "5678", "current": "1234" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);

    // Clearing needs the current PIN; then hasPin flips off.
    let (status, body) = t
        .signed_in(&token)
        .send("DELETE", "/api/auth/me/pin", json!({ "current": "5678" }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["hasPin"], json!(false));

    // With no PIN set, verify is a permissive 204 (nothing to gate).
    let (status, _) = t
        .signed_in(&token)
        .post("/api/auth/pin/verify", json!({ "pin": "9999" }))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn clearing_a_pin_needs_the_current_one_and_is_a_no_op_without_any() {
    let t = test_app();
    let (_uid, token) = seed_session(
        &t.state,
        "clear@test.dev",
        "clearer",
        &[Permission::Playback],
    );

    let (status, body) = t
        .signed_in(&token)
        .send("DELETE", "/api/auth/me/pin", json!({ "current": "0000" }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["hasPin"], json!(false));

    t.signed_in(&token)
        .patch("/api/auth/me/pin", json!({ "pin": "1234" }))
        .await;
    let (status, _) = t
        .signed_in(&token)
        .send("DELETE", "/api/auth/me/pin", json!({ "current": "0000" }))
        .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn every_pin_handler_refuses_when_the_stored_pin_is_unreadable() {
    let t = test_app();
    let (uid, token) = t.member("broken");
    t.state
        .db
        .get()
        .expect("a connection")
        .execute(
            "UPDATE users SET pin_hash = X'00ff' WHERE id = ?1",
            rusqlite::params![uid],
        )
        .expect("corrupt the stored pin");

    for (method, body) in [
        ("POST", json!({ "pin": "1234" })),
        ("PATCH", json!({ "pin": "1234" })),
        ("DELETE", json!({ "current": "1234" })),
    ] {
        let uri = if method == "POST" {
            "/api/auth/pin/verify"
        } else {
            "/api/auth/me/pin"
        };
        let (status, _) = t.signed_in(&token).send(method, uri, body).await;
        assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR, "{method} {uri}");
    }
}

#[tokio::test]
async fn a_pin_that_cannot_be_written_is_refused_rather_than_reported_set() {
    let t = test_app();
    let (_uid, token) = t.member("sealed");
    t.signed_in(&token)
        .patch("/api/auth/me/pin", json!({ "pin": "1234" }))
        .await;
    t.sql(
        "CREATE TRIGGER no_pin_writes BEFORE UPDATE OF pin_hash ON users \
             BEGIN SELECT RAISE(ABORT,'sealed'); END",
    );

    let (status, _) = t
        .signed_in(&token)
        .patch(
            "/api/auth/me/pin",
            json!({ "pin": "5678", "current": "1234" }),
        )
        .await;
    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);

    let (status, _) = t
        .signed_in(&token)
        .send("DELETE", "/api/auth/me/pin", json!({ "current": "1234" }))
        .await;
    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn a_dead_access_token_says_so_rather_than_asking_for_a_pin() {
    let t = test_app();
    for body in [
        json!({ "accessToken": "" }),
        json!({ "accessToken": "   " }),
        json!({ "accessToken": "no-such-token" }),
    ] {
        let (status, out) = t.signed_out().post("/api/auth/token", body.clone()).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED, "{body}");
        assert_eq!(out["tokenInvalid"], json!(true), "{body}");
    }
}

async fn locked_account(t: &crate::api::test_support::TestApp, tag: &str) -> String {
    let (_uid, token) = crate::api::test_support::seed_session_pw(
        &t.state,
        &format!("{tag}@test.dev"),
        tag,
        "the password",
        &[Permission::Playback],
    );
    let (status, _) = t
        .signed_in(&token)
        .patch("/api/auth/me/pin", json!({ "pin": "4821" }))
        .await;
    assert_eq!(status, StatusCode::OK);
    token
}

#[tokio::test]
async fn a_forgotten_pin_is_cleared_with_the_account_password() {
    let t = test_app();
    let token = locked_account(&t, "forgetful").await;

    let (status, body) = t
        .signed_in(&token)
        .send(
            "DELETE",
            "/api/auth/me/pin",
            json!({ "password": "the password" }),
        )
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["hasPin"], json!(false));
}

#[tokio::test]
async fn a_wrong_password_leaves_the_pin_and_enough_of_them_start_the_cooldown() {
    let t = test_app();
    let token = locked_account(&t, "guesser").await;
    let guesser = t.signed_in(&token);
    let guess = || {
        guesser.send(
            "DELETE",
            "/api/auth/me/pin",
            json!({ "password": "a guess" }),
        )
    };

    let (first, _) = guess().await;
    let mut last = first;
    for _ in 0..5 {
        last = guess().await.0;
    }
    let (_, me) = t.signed_in(&token).get("/api/auth/me").await;

    assert_eq!(first, StatusCode::UNAUTHORIZED);
    assert_eq!(last, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(me["user"]["hasPin"], json!(true));
}
