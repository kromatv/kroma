//! Integration tests for the registration-invite lifecycle (`src/api/invites.rs`)
//! and the invite-gated `POST /auth/register` consume path (`src/api/accounts.rs`).
//! All DB-only: minting, listing, public validity check, redemption, and revoke.

use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{test_app, test_app_served_at, TestApp, PASSWORD};

async fn mint_invite(t: &TestApp, perms: &[&str]) -> String {
    let body = json!({ "permissions": perms });
    let (status, minted) = t.owner().post("/api/invites", body).await;
    assert_eq!(status, StatusCode::OK);
    minted["token"].as_str().expect("invite token").to_string()
}

async fn still_valid(t: &TestApp, token: &str) -> Value {
    let uri = format!("/api/invites/{token}");
    let (status, check) = t.signed_out().get(&uri).await;
    assert_eq!(status, StatusCode::OK);
    check["valid"].clone()
}

async fn joins(
    t: &TestApp,
    (email, username): (&str, &str),
    invite: Option<&str>,
) -> (StatusCode, Value) {
    let body = json!({
        "email": email, "username": username, "password": PASSWORD, "inviteToken": invite,
    });
    t.signed_out().post("/api/auth/register", body).await
}

#[tokio::test]
async fn an_invite_is_valid_from_its_making_to_its_removal() {
    let t = test_app_served_at(Some("https://kroma.test"), None);

    let (_, minted) = t.owner().post("/api/invites", json!({})).await;
    let token = minted["token"].as_str().unwrap();
    let (_, listed) = t.owner().get("/api/invites").await;
    let before = still_valid(&t, token).await;
    let (removed, _) = t.owner().delete(&format!("/api/invites/{token}")).await;
    let after = still_valid(&t, token).await;

    let link = format!("https://kroma.test/join?invite={token}");
    assert_eq!(minted["url"], json!(link));
    assert_eq!(listed[0]["token"], json!(token));
    assert_eq!(removed, StatusCode::NO_CONTENT);
    assert_eq!((before, after), (json!(true), json!(false)));
}

#[tokio::test]
async fn an_invite_makes_one_account_which_inherits_its_permissions() {
    let t = test_app();
    let invite = mint_invite(&t, &["playback", "requests.create"]).await;

    let (first, joined) = joins(&t, ("joiner@test.dev", "joiner"), Some(&invite)).await;
    let (second, _) = joins(&t, ("second@test.dev", "second"), Some(&invite)).await;

    assert_eq!((first, second), (StatusCode::OK, StatusCode::FORBIDDEN));
    assert_eq!(joined["user"]["username"], json!("joiner"));
    let inherited = joined["user"]["permissions"]
        .as_array()
        .expect("permissions");
    assert!(inherited.contains(&json!("requests.create")), "{joined}");
    assert!(joined["token"].is_string() && joined["accessToken"].is_string());
}

#[tokio::test]
async fn nobody_joins_without_a_valid_invite_once_the_owner_exists() {
    let t = test_app();

    let (without, _) = joins(&t, ("noinvite@test.dev", "noinvite"), None).await;
    let (made_up, _) = joins(&t, ("bad@test.dev", "bad"), Some("not-a-real-invite")).await;

    assert_eq!([without, made_up], [StatusCode::FORBIDDEN; 2]);
}

#[tokio::test]
async fn a_malformed_or_taken_name_is_refused_and_keeps_the_invite() {
    let t = test_app();
    let invite = mint_invite(&t, &["playback"]).await;

    let (malformed, _) = joins(&t, ("nope", "x"), None).await;
    let (taken_email, _) = joins(&t, ("owner@test.dev", "dupe"), Some(&invite)).await;
    let (taken_name, _) = joins(&t, ("fresh@test.dev", "owner"), Some(&invite)).await;

    assert_eq!(malformed, StatusCode::BAD_REQUEST);
    assert_eq!([taken_email, taken_name], [StatusCode::CONFLICT; 2]);
    assert_eq!(still_valid(&t, &invite).await, json!(true));
}

#[tokio::test]
async fn invites_belong_to_who_manages_the_accounts() {
    let t = test_app();
    let (_, member) = t.member("invite-member");
    let body = json!({ "permissions": ["playback"] });

    let (minted, _) = t.signed_in(&member).post("/api/invites", body).await;
    let (listed, _) = t.signed_in(&member).get("/api/invites").await;

    assert_eq!([minted, listed], [StatusCode::FORBIDDEN; 2]);
}

#[tokio::test]
async fn checking_an_invite_refuses_when_the_invites_are_gone() {
    let t = test_app();
    t.sql("DROP TABLE invites");

    let (status, _) = t.signed_out().get("/api/invites/whatever").await;

    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}
