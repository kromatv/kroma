use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{PASSWORD, TestApp, test_app};

use super::{change_password, login, patch_me};

// Every self-service update reads, validates, then writes, with an error arm
// that returns the failure instead of the happy response — the difference
// between "your name is now X" and a 500 that half-applied. A trigger makes
// writes to `users` fail like a corrupt/read-only DB while reads keep working,
// so each handler gets all the way to its write before failing.
fn freeze_users(t: &TestApp) {
    t.sql(
        "CREATE TRIGGER no_user_writes BEFORE UPDATE ON users \
             BEGIN SELECT RAISE(ABORT, 'database is locked'); END;",
    );
}

#[tokio::test]
async fn a_failed_write_is_a_failure_and_the_account_stays_as_it_was() {
    let t = test_app();
    let (_, session) = t.member("ana");
    freeze_users(&t);

    for (field, asked, kept) in [
        ("username", "renamed", "ana"),
        ("email", "new@test.dev", "ana@test.dev"),
    ] {
        let (status, _) = patch_me(&t, &session, json!({ field: asked })).await;

        assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR, "{field}");
        let (_, me) = t.signed_in(&session).get("/api/auth/me").await;
        assert_eq!(me["user"][field], kept);
    }
}

#[tokio::test]
async fn a_failed_language_write_is_a_failure_for_each_of_the_three() {
    // UI, audio and subtitle language are three separate writes behind one
    // request; each needs its own arm or a failure on the second would be
    // reported as a success.
    let t = test_app();
    let (_id, token) = t.member("ana");
    freeze_users(&t);

    for field in ["language", "audioLanguage", "subtitleLanguage"] {
        let (status, _) = patch_me(&t, &token, json!({ field: "fr" })).await;
        assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR, "{field}");
    }
}

#[tokio::test]
async fn a_failed_password_write_leaves_the_old_password_working() {
    // The worst case in the file: reporting a rotation that did not happen
    // leaves the user believing a stolen credential was evicted.
    let t = test_app();
    let (_, session) = t.member_with("ana", PASSWORD);
    freeze_users(&t);

    let changed = change_password(&t, &session, [PASSWORD, "a whole new password"]).await;
    let (with_the_old_one, _) = login(&t, "10.9.0.1", "ana@test.dev", PASSWORD).await;

    assert_eq!(changed, StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(with_the_old_one, StatusCode::OK);
}

#[tokio::test]
async fn a_frozen_database_does_not_stop_an_account_reading_itself() {
    // The guard above only proves anything if reads still work; otherwise every
    // one of those 500s could be the authentication failing instead.
    let t = test_app();
    let (_id, token) = t.member("ana");
    freeze_users(&t);

    let (status, me) = t.signed_in(&token).get("/api/auth/me").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(me["user"]["email"], "ana@test.dev");
}
