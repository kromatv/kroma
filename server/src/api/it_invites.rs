//! Integration tests for the registration-invite lifecycle (`src/api/invites.rs`)
//! and the invite-gated `POST /auth/register` consume path (`src/api/accounts.rs`).
//! All DB-only: minting, listing, public validity check, redemption, and revoke.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{test_app, PASSWORD};

async fn mint_invite(t: &crate::api::test_support::TestApp, perms: serde_json::Value) -> String {
    let (status, body) = t
        .owner()
        .post("/api/invites", json!({ "permissions": perms }))
        .await;
    assert_eq!(status, StatusCode::OK);
    body["token"].as_str().expect("invite token").to_string()
}

#[tokio::test]
async fn invite_create_list_check_and_delete() {
    let t = test_app();

    let token = mint_invite(&t, json!(["playback"])).await;

    let (status, list) = t.owner().get("/api/invites").await;
    assert_eq!(status, StatusCode::OK);
    assert!(list
        .as_array()
        .unwrap()
        .iter()
        .any(|i| i["token"] == json!(token)));

    // The public check validates it without a session (the invitee isn't a user).
    let (status, chk) = t.signed_out().get(&format!("/api/invites/{token}")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(chk["valid"], json!(true));

    let (status, _) = t.owner().delete(&format!("/api/invites/{token}")).await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, chk) = t.signed_out().get(&format!("/api/invites/{token}")).await;
    assert_eq!(chk["valid"], json!(false));
}

#[tokio::test]
async fn register_consumes_an_invite_and_inherits_its_permissions() {
    let t = test_app();
    let token = mint_invite(&t, json!(["playback", "requests.create"])).await;

    let (status, body) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({
                "email": "joiner@test.dev",
                "username": "joiner",
                "password": PASSWORD,
                "inviteToken": token,
            }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["username"], json!("joiner"));
    let perms = body["user"]["permissions"].as_array().expect("permissions");
    assert!(
        perms.iter().any(|p| p == "requests.create"),
        "inherits the invite's perms"
    );
    assert!(body["token"].is_string() && body["accessToken"].is_string());

    // The invite is single-use: a second attempt with the same token is refused.
    let (status, _) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({
                "email": "second@test.dev",
                "username": "second",
                "password": PASSWORD,
                "inviteToken": token,
            }),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn register_requires_a_valid_invite_after_the_owner_exists() {
    let t = test_app();

    // No invite token -> registration is closed (invite-only) -> 403.
    let (status, _) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({ "email": "noinvite@test.dev", "username": "noinvite", "password": PASSWORD }),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, _) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({
                "email": "badinvite@test.dev",
                "username": "badinvite",
                "password": PASSWORD,
                "inviteToken": "not-a-real-invite",
            }),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn register_rejects_a_malformed_body_and_a_duplicate_email() {
    let t = test_app();

    // Invalid email (no '@') -> 400, before any invite is consulted.
    let (status, _) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({ "email": "nope", "username": "x", "password": PASSWORD }),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // The seeded owner already owns owner@test.dev; a fresh invite + that email
    // is a 409 (the email pre-check fires before the invite is burned).
    let token = mint_invite(&t, json!(["playback"])).await;
    let (status, _) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({
                "email": "owner@test.dev",
                "username": "dupe",
                "password": PASSWORD,
                "inviteToken": token,
            }),
        )
        .await;
    assert_eq!(status, StatusCode::CONFLICT);
}

#[tokio::test]
async fn register_rejects_a_taken_username_before_burning_the_invite() {
    let t = test_app();
    // The seeded owner already holds the username "owner"; a fresh invite + that
    // username is a 409 (the username pre-check fires before the invite is spent).
    let token = mint_invite(&t, json!(["playback"])).await;
    let (status, _) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({
                "email": "fresh@test.dev",
                "username": "owner",
                "password": PASSWORD,
                "inviteToken": token,
            }),
        )
        .await;
    assert_eq!(status, StatusCode::CONFLICT);

    // The invite survived the rejected attempt and still validates.
    let (_, chk) = t.signed_out().get(&format!("/api/invites/{token}")).await;
    assert_eq!(chk["valid"], json!(true));
}

#[tokio::test]
async fn invite_management_requires_users_manage() {
    let t = test_app();
    let m = t.member("invite-member").1;
    let (status, _) = t
        .signed_in(&m)
        .post("/api/invites", json!({ "permissions": ["playback"] }))
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = t.signed_in(&m).get("/api/invites").await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn checking_an_invite_refuses_when_the_invites_are_gone() {
    let t = test_app();
    t.sql("DROP TABLE invites");

    let (status, _) = t.signed_out().get("/api/invites/whatever").await;
    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}
