//! Integration tests for the auth / accounts endpoints (`src/api/accounts.rs`).
//! Real requests through the wired router; asserts status + JSON shape.

use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{raw, seed_access_token, store_settings, test_app};
use crate::db;

mod faults;

#[tokio::test]
async fn auth_config_reports_accounts_exist() {
    let t = test_app();
    let (status, body) = t.signed_out().get("/api/auth/config").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["hasAccounts"], json!(true));
    assert_eq!(body["publicUserList"], json!(false));
}

#[tokio::test]
async fn me_requires_a_valid_bearer() {
    let t = test_app();

    let (status, _) = t.signed_out().get("/api/auth/me").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED, "no token -> 401");

    let (status, _) = t.signed_in("not-a-real-token").get("/api/auth/me").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED, "unknown token -> 401");

    let (status, body) = t.owner().get("/api/auth/me").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["id"], json!(t.user_id));
    assert_eq!(body["user"]["username"], json!("owner"));
}

#[tokio::test]
async fn a_television_is_a_device_of_the_account_only_once_its_code_is_right() {
    let t = test_app();
    let devices = || {
        db::list_access_tokens(&t.state.db, &t.user_id)
            .unwrap()
            .len()
    };
    let owner = t.owner();
    let enter =
        |code: Value| owner.post("/api/auth/quickconnect/authorize", json!({ "code": code }));
    let (_, shown) = t
        .signed_out()
        .post("/api/auth/quickconnect/initiate", None)
        .await;
    let before = devices();

    let (wrong, _) = enter(json!("no such code")).await;
    let after_a_wrong_code = devices();
    let (right, _) = enter(shown["code"].clone()).await;

    assert_eq!((wrong, after_a_wrong_code), (StatusCode::NOT_FOUND, before));
    assert_eq!((right, devices()), (StatusCode::NO_CONTENT, before + 1));
}

#[tokio::test]
async fn patch_me_updates_the_display_name() {
    let t = test_app();
    let (status, body) = t
        .owner()
        .patch("/api/auth/me", json!({ "username": "Renamed" }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["username"], json!("Renamed"));

    let (_, me) = t.owner().get("/api/auth/me").await;
    assert_eq!(me["user"]["username"], json!("Renamed"));
}

#[tokio::test]
async fn patch_me_rejects_an_empty_username() {
    let t = test_app();
    let (status, _) = t
        .owner()
        .patch("/api/auth/me", json!({ "username": "   " }))
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn sessions_list_flags_the_current_device() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/auth/me/sessions").await;
    assert_eq!(status, StatusCode::OK);
    let sessions = body.as_array().expect("sessions array");
    assert_eq!(sessions.len(), 1);
    assert_eq!(sessions[0]["current"], json!(true));
    assert_eq!(sessions[0]["userAgent"], json!("integration-test"));
}

#[tokio::test]
async fn exchanging_a_token_relabels_the_device() {
    let t = test_app();
    let access = seed_access_token(&t.state, &t.user_id, true);

    let ua = "Kroma/1.0 (iPhone 17 Pro; iOS 26.0)";
    let (status, _, body) = raw(
        &t.app,
        "POST",
        "/api/auth/token",
        None,
        Some(json!({ "accessToken": access })),
        &[("user-agent", ua)],
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (_, sessions) = t.owner().get("/api/auth/me/sessions").await;
    let rows = sessions.as_array().expect("sessions array");
    let labels: Vec<_> = rows.iter().map(|s| s["userAgent"].clone()).collect();
    assert!(
        labels.contains(&json!(ua)),
        "device re-labelled, got {labels:?}"
    );
    assert!(
        labels.contains(&json!("integration-test")),
        "other devices untouched"
    );
    assert!(body["token"].as_str().is_some_and(|s| !s.is_empty()));
}

#[tokio::test]
async fn sessions_list_requires_auth() {
    let t = test_app();
    let (status, _) = t.signed_out().get("/api/auth/me/sessions").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn user_roster_is_private_by_default_and_opens_with_the_setting() {
    let t = test_app();

    let (status, body) = t.signed_out().get("/api/users").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.as_array().map(Vec::len), Some(0));

    store_settings(&t, &[("publicUserList", json!(true))]);
    let (status, body) = t.signed_out().get("/api/users").await;
    assert_eq!(status, StatusCode::OK);
    let users = body.as_array().expect("users array");
    assert_eq!(users.len(), 1);
    assert_eq!(users[0]["username"], json!("owner"));
    assert!(users[0].get("email").is_none());
}

#[tokio::test]
async fn logout_is_a_no_content_noop_without_a_token() {
    let t = test_app();
    let (status, _) = t.signed_out().post("/api/auth/logout", None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn a_second_account_can_get_its_own_session() {
    let t = test_app();
    let (uid, token) = t.member("member");
    let (status, body) = t.signed_in(&token).get("/api/auth/me").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["id"], json!(uid));
    assert_ne!(uid, t.user_id);
}

#[tokio::test]
async fn a_login_with_a_32_kib_password_is_refused_before_it_is_hashed() {
    let t = test_app();
    let body = json!({ "email": "owner", "password": "a".repeat(32 * 1024) });

    let (status, _) = t.signed_out().post("/api/auth/login", body).await;

    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_burst_of_wrong_logins_from_one_address_checks_no_more_than_the_allowance() {
    let t = test_app();
    let body = json!({ "email": "nobody-at-all", "password": "wrong-password" });

    let burst: Vec<_> = (0..20)
        .map(|_| {
            let (app, body) = (t.app.clone(), body.clone());
            let forwarded = [("x-forwarded-for", "198.51.100.77")];
            tokio::spawn(async move {
                raw(
                    &app,
                    "POST",
                    "/api/auth/login",
                    None,
                    Some(body),
                    &forwarded,
                )
                .await
                .0
            })
        })
        .collect();
    let mut statuses = Vec::new();
    for request in burst {
        statuses.push(request.await.expect("a login finished"));
    }

    let checked = statuses
        .iter()
        .filter(|s| **s == StatusCode::UNAUTHORIZED)
        .count();
    let refused = statuses
        .iter()
        .filter(|s| **s == StatusCode::TOO_MANY_REQUESTS)
        .count();
    assert_eq!((checked, refused), (4, 16), "{statuses:?}");
}
