use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, seed_access_token, test_app};
use crate::db;
use crate::model::Permission;

use super::login;

async fn delete_me(t: &TestApp, session: &str, body: Value) -> StatusCode {
    let caller = t.signed_in(session);
    caller.send("DELETE", "/api/auth/me", body).await.0
}

async fn deletion(t: &TestApp, session: &str) -> Value {
    t.signed_in(session).get("/api/auth/me/deletion").await.1
}

fn is_there(t: &TestApp, id: &str) -> bool {
    db::user_by_id(&t.state.db, id).unwrap().is_some()
}

#[tokio::test]
async fn a_member_deletes_their_account_and_nothing_signs_them_in_again() {
    let t = test_app();
    let (id, session) = t.member_with("ana", "hunter2");
    let device = json!({ "accessToken": seed_access_token(&t.state, &id, true) });

    let asked = deletion(&t, &session).await;
    let deleted = delete_me(&t, &session, json!({ "password": "hunter2" })).await;
    let (still, _) = t.signed_in(&session).get("/api/auth/me").await;
    let (token, _) = t.signed_out().post("/api/auth/token", device).await;
    let (password, _) = login(&t, "10.0.9.1", "ana", "hunter2").await;

    assert_eq!(asked, json!({ "needsPassword": true, "onlyAdmin": false }));
    assert_eq!(deleted, StatusCode::NO_CONTENT);
    assert_eq!([still, token, password], [StatusCode::UNAUTHORIZED; 3]);
    assert!(!is_there(&t, &id));
}

#[tokio::test]
async fn an_account_with_a_password_goes_only_with_it() {
    let t = test_app();
    let (id, session) = t.member_with("ana", "hunter2");

    let silent = delete_me(&t, &session, json!({})).await;
    let wrong = delete_me(&t, &session, json!({ "password": "nope" })).await;

    assert_eq!([silent, wrong], [StatusCode::UNAUTHORIZED; 2]);
    assert!(is_there(&t, &id));
}

#[tokio::test]
async fn five_wrong_passwords_hold_the_deletion_back() {
    let t = test_app();
    let (id, session) = t.member_with("ana", "hunter2");
    for _ in 0..5 {
        delete_me(&t, &session, json!({ "password": "nope" })).await;
    }

    let held = delete_me(&t, &session, json!({ "password": "hunter2" })).await;

    assert_eq!(held, StatusCode::TOO_MANY_REQUESTS);
    assert!(is_there(&t, &id));
}

#[tokio::test]
async fn an_account_without_a_password_goes_on_its_session_alone() {
    let t = test_app();
    let (id, session) = t.member("ana");
    db::set_user_password(&t.state.db, &id, "").unwrap();

    let asked = deletion(&t, &session).await;
    let deleted = delete_me(&t, &session, json!({})).await;

    assert_eq!(asked["needsPassword"], json!(false));
    assert_eq!(deleted, StatusCode::NO_CONTENT);
    assert!(!is_there(&t, &id));
}

#[tokio::test]
async fn the_only_admin_is_told_to_hand_the_server_over_first() {
    let t = test_app();
    db::set_user_password(&t.state.db, &t.user_id, "").unwrap();

    let asked = deletion(&t, &t.token).await;
    let refused = delete_me(&t, &t.token, json!({})).await;
    t.account("next", &Permission::all());
    let handed_over = delete_me(&t, &t.token, json!({})).await;

    assert_eq!(asked["onlyAdmin"], json!(true));
    assert_eq!(refused, StatusCode::CONFLICT);
    assert_eq!(handed_over, StatusCode::NO_CONTENT);
}
