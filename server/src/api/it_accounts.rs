//! Integration tests for the self-service account surface (`src/api/accounts.rs`):
//! password change, logout / session revoke, playback-language preferences,
//! uniqueness checks, and the DB-only slice of Quick Connect. Every branch here
//! is reachable without an image encoder, WebAuthn, a second device, or the
//! network. The profile-PIN handlers are covered in `it_pin`.

use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{PASSWORD, TestApp, raw, seed_access_token, test_app, upload};

mod faults;
mod frozen_database;
mod identifiers;
mod profile;
mod quick_connect;
mod sessions;

async fn patch_me(t: &TestApp, session: &str, change: Value) -> (StatusCode, Value) {
    t.signed_in(session).patch("/api/auth/me", change).await
}

async fn change_password(t: &TestApp, session: &str, from_to: [&str; 2]) -> StatusCode {
    let [current, next] = from_to;
    t.signed_in(session)
        .patch(
            "/api/auth/me/password",
            json!({ "current": current, "next": next }),
        )
        .await
        .0
}

// Gives each call its own source IP so the process-wide brute-force guard
// can't leak lockouts between parallel tests.
async fn login(t: &TestApp, ip: &str, id: &str, pw: &str) -> (StatusCode, Value) {
    let (status, _h, body) = raw(
        &t.app,
        "POST",
        "/api/auth/login",
        None,
        Some(json!({ "email": id, "password": pw })),
        &[("cf-connecting-ip", ip)],
    )
    .await;
    (status, body)
}
