use serde_json::json;

use crate::api::test_support::{seed_session_pw, test_app, PASSWORD};
use crate::model::Permission;

#[tokio::test]
async fn registration_without_an_invite_does_not_say_whether_an_email_exists() {
    let t = test_app();
    t.member_with("taken", "right-password");

    let (taken, _) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({ "email": "taken@test.dev", "username": "fresh", "password": PASSWORD }),
        )
        .await;
    let (free, _) = t
        .signed_out()
        .post(
            "/api/auth/register",
            json!({ "email": "free@test.dev", "username": "fresh", "password": PASSWORD }),
        )
        .await;

    assert_eq!(taken, free);
}

#[tokio::test]
async fn an_email_cannot_be_set_to_another_users_username() {
    let t = test_app();
    seed_session_pw(
        &t.state,
        "bob@test.dev",
        "bob@home",
        "right-password",
        &[Permission::Playback],
    );
    let (_, member) = t.member_with("eve", "right-password");

    let (status, _) = t
        .signed_in(&member)
        .patch("/api/auth/me", json!({ "email": "bob@home" }))
        .await;

    assert_eq!(status, axum::http::StatusCode::CONFLICT);
}
