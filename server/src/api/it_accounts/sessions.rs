use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, seed_access_token, test_app};

use super::login;

async fn exchange(t: &TestApp, device: Value) -> (StatusCode, Value) {
    t.signed_out().post("/api/auth/token", device).await
}

// An account behind the PIN `1234`: its id.
async fn behind_a_pin(t: &TestApp, name: &str) -> String {
    let (id, session) = t.member_with(name, "pw");
    let pin = json!({ "pin": "1234" });
    let (status, _) = t.signed_in(&session).patch("/api/auth/me/pin", pin).await;
    assert_eq!(status, StatusCode::OK);
    id
}

#[tokio::test]
async fn login_succeeds_by_email_or_username() {
    let t = test_app();
    t.member_with("gwen", "hunter2");

    // By email: a fresh device token pair + the account back.
    let (status, body) = login(&t, "10.0.0.1", "gwen@test.dev", "hunter2").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["token"].is_string() && body["accessToken"].is_string());
    assert_eq!(body["user"]["username"], json!("gwen"));

    // The profile picker only knows the username, so login accepts it too.
    let (status, body) = login(&t, "10.0.0.2", "gwen", "hunter2").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["email"], json!("gwen@test.dev"));
}

#[tokio::test]
async fn login_rejects_a_wrong_password_and_an_unknown_account() {
    let t = test_app();
    t.member_with("peter", "correct");

    // Wrong password -> 401 (same shape as an unknown account).
    let (status, _) = login(&t, "10.0.1.1", "peter@test.dev", "nope").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    // Unknown identifier -> 401, indistinguishable from a bad password.
    let (status, _) = login(&t, "10.0.1.2", "ghost@test.dev", "whatever").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn login_locks_out_a_source_after_five_failures() {
    let t = test_app();
    t.member_with("miles", "correct");
    let ip = "10.0.2.99";

    // Four wrong tries are plain 401s.
    for _ in 0..4 {
        let (status, _) = login(&t, ip, "miles@test.dev", "wrong").await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
    }
    // The fifth trips the escalating cooldown -> 429 with a retryAfter.
    let (status, body) = login(&t, ip, "miles@test.dev", "wrong").await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert!(body["retryAfter"].as_i64().unwrap_or(0) > 0);

    // While locked, even the correct password is refused up front with 429.
    let (status, _) = login(&t, ip, "miles@test.dev", "correct").await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn exchange_token_rejects_blank_and_unknown_tokens() {
    let t = test_app();

    // An empty access token is invalid before any lookup.
    let (status, body) = exchange(&t, json!({ "accessToken": "  " })).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["tokenInvalid"], json!(true));

    // An unknown token reads the same (tokenInvalid -> re-login with a password).
    let (status, body) = exchange(&t, json!({ "accessToken": "nope" })).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["tokenInvalid"], json!(true));
}

#[tokio::test]
async fn exchange_token_mints_a_session_for_a_pinless_account() {
    let t = test_app();
    let (uid, _) = t.member("swap");
    // No PIN on the account -> the gate is skipped and a fresh session is minted.
    let access = seed_access_token(&t.state, &uid, false);
    let (status, body) = exchange(&t, json!({ "accessToken": access })).await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["token"].is_string());
    assert_eq!(body["user"]["id"], json!(uid));
}

#[tokio::test]
async fn exchange_token_enforces_the_pin_gate() {
    let t = test_app();
    let id = behind_a_pin(&t, "locked").await;
    let access = seed_access_token(&t.state, &id, false);
    let typed = |pin: &str| json!({ "accessToken": access, "pin": pin });
    let silent = json!({ "accessToken": access });

    let (no_pin, asked) = exchange(&t, silent.clone()).await;
    let (wrong_pin, _) = exchange(&t, typed("0000")).await;
    let (right_pin, opened) = exchange(&t, typed("1234")).await;
    let (once_verified, _) = exchange(&t, silent).await;

    assert_eq!([no_pin, wrong_pin], [StatusCode::UNAUTHORIZED; 2]);
    assert_eq!(asked["pinRequired"], json!(true));
    assert_eq!([right_pin, once_verified], [StatusCode::OK; 2]);
    assert_eq!(opened["user"]["id"], json!(id));
}

#[tokio::test]
async fn relock_clears_the_pin_verified_flag() {
    let t = test_app();
    let id = behind_a_pin(&t, "relock").await;
    let access = seed_access_token(&t.state, &id, true);

    for token in [access.as_str(), ""] {
        let device = json!({ "accessToken": token });
        let (status, _) = t.signed_out().post("/api/auth/relock", device).await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    }

    let (status, body) = exchange(&t, json!({ "accessToken": access })).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["pinRequired"], json!(true));
}

#[tokio::test]
async fn logout_also_revokes_the_supplied_access_token() {
    let t = test_app();
    let (uid, token) = t.member("signout");
    let access = seed_access_token(&t.state, &uid, true);

    // A full sign-out passes the device access token so it can't be re-exchanged.
    let (status, _) = t
        .signed_in(&token)
        .post("/api/auth/logout", json!({ "accessToken": access }))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = exchange(&t, json!({ "accessToken": access })).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn logout_ends_the_session_of_a_device_that_sends_its_access_token_alone() {
    let t = test_app();
    let (uid, _) = t.member("phone");
    let access = seed_access_token(&t.state, &uid, true);
    let device = Some(json!({ "accessToken": access }));
    let (_, opened) = t.signed_out().post("/api/auth/token", device.clone()).await;
    let bearer = opened["token"].as_str().unwrap();
    let (before, _) = t.signed_in(bearer).get("/api/auth/me").await;

    t.signed_out().post("/api/auth/logout", device).await;

    let (after, _) = t.signed_in(bearer).get("/api/auth/me").await;
    assert_eq!([before, after], [StatusCode::OK, StatusCode::UNAUTHORIZED]);
}

#[tokio::test]
async fn logout_revokes_the_current_session() {
    let t = test_app();
    let (_uid, token) = t.member("bye");
    let (status, _) = t.signed_in(&token).get("/api/auth/me").await;
    assert_eq!(status, StatusCode::OK);

    let (status, _) = t.signed_in(&token).post("/api/auth/logout", None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    // The bearer's session was deleted -> the next authed read is 401.
    let (status, _) = t.signed_in(&token).get("/api/auth/me").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn revoke_session_by_id_then_404_on_unknown() {
    let t = test_app();

    // A bogus device id is not one of the caller's devices -> 404 (session live).
    let (status, _) = t.owner().delete("/api/auth/me/sessions/ghost-device").await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // The real device id from the session list revokes cleanly.
    let (_, sessions) = t.owner().get("/api/auth/me/sessions").await;
    let id = sessions[0]["id"].as_str().expect("device id").to_string();
    let (status, _) = t
        .owner()
        .delete(&format!("/api/auth/me/sessions/{id}"))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}
