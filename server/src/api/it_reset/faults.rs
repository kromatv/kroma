//! The credential-reset and verification handlers under a broken store: every
//! arm that answers a database failure rather than unwrapping it. The schema is
//! reshaped out from under a live app, the way `it_accounts::faults` does it.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{TestApp, test_app};
use crate::db;
use crate::services::auth;

const FUTURE: i64 = 9_999_999_999;

const CODE: &str = "CODE1234";

// The link `tok`, good for whoever types `CODE` with it.
fn mint(t: &TestApp, user_id: &str) {
    let code = auth::hash_password(CODE);
    db::create_reset(&t.state.db, "tok", user_id, &code, user_id, FUTURE).expect("mint a reset");
}

#[tokio::test]
async fn a_good_link_whose_account_cannot_be_read_greets_nobody() {
    let t = test_app();
    let (uid, _) = t.member("abe");
    mint(&t, &uid);
    t.sql("ALTER TABLE users RENAME COLUMN username TO username_gone");

    let (status, body) = t.signed_out().get("/api/auth/reset/tok").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["valid"], json!(true));
    assert_eq!(body["username"], json!(null));
}

// What a good link and its code are answered while `trigger` is in the way.
async fn redeemed_under(trigger: &str) -> StatusCode {
    let t = test_app();
    let (uid, _) = t.member_with("bea", "old-password");
    mint(&t, &uid);
    t.sql(trigger);
    let redeemed = json!({ "token": "tok", "code": CODE, "password": "a-new-password" });
    t.signed_out().post("/api/auth/reset", redeemed).await.0
}

#[tokio::test]
async fn a_link_that_vanishes_between_the_code_and_the_consume_is_refused() {
    let vanishing = "CREATE TRIGGER reset_vanishes BEFORE UPDATE OF used_at ON credential_resets \
                     BEGIN DELETE FROM credential_resets WHERE token = OLD.token; END";

    assert_eq!(redeemed_under(vanishing).await, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_write_that_fails_refuses_rather_than_reporting_a_reset() {
    for (column, table) in [("used_at", "credential_resets"), ("password_hash", "users")] {
        let refusing = format!(
            "CREATE TRIGGER refuses BEFORE UPDATE OF {column} ON {table} \
             BEGIN SELECT RAISE(FAIL,'no'); END"
        );

        let answer = redeemed_under(&refusing).await;

        assert_eq!(answer, StatusCode::INTERNAL_SERVER_ERROR, "{column}");
    }
}

#[tokio::test]
async fn a_link_refuses_when_the_table_it_is_read_from_is_gone() {
    let redeemed = json!({ "token": "tok", "code": CODE, "password": "a-new-password" });
    for (table, (method, uri), body) in [
        (
            "credential_resets",
            ("GET", "/api/auth/reset/tok"),
            json!(null),
        ),
        ("credential_resets", ("POST", "/api/auth/reset"), redeemed),
        (
            "email_verifications",
            ("GET", "/api/auth/verify-email/tok"),
            json!(null),
        ),
        (
            "email_verifications",
            ("POST", "/api/auth/verify-email"),
            json!({ "token": "tok" }),
        ),
    ] {
        let t = test_app();
        t.sql(&format!("DROP TABLE {table}"));

        let (status, _) = t.signed_out().send(method, uri, body).await;

        assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR, "{method} {uri}");
    }
}
