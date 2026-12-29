use axum::http::StatusCode;
use serde_json::json;

use super::libraries::restore;
use crate::api::test_support::{TestApp, fetch, test_app};

const IMPORT: &str = "/api/admin/backup/import";

fn backup_of(t: &TestApp) -> Vec<u8> {
    crate::services::backup::export(&t.state.db, &t.state.config.data_dir, None).unwrap()
}

#[tokio::test]
async fn whoever_restores_their_old_server_on_a_new_one_stays_signed_in() {
    let old = test_app();
    let new = test_app();

    let (restored, _) = restore(&new, IMPORT, backup_of(&old), &[]).await;

    let (status, me) = new.signed_in(&new.token).get("/api/auth/me").await;
    assert_ne!(old.user_id, new.user_id);
    assert_eq!([restored, status], [StatusCode::OK, StatusCode::OK]);
    assert_eq!(me["user"]["id"], old.user_id.as_str());
}

#[tokio::test]
async fn a_server_that_cannot_keep_the_session_restores_the_backup_all_the_same() {
    let (old, new) = (test_app(), test_app());
    new.sql(
        "CREATE TRIGGER sealed BEFORE UPDATE OF user_id ON sessions \
         BEGIN SELECT RAISE(ABORT, 'sealed'); END",
    );

    let (restored, _) = restore(&new, IMPORT, backup_of(&old), &[]).await;

    let (status, _) = new.owner().get("/api/auth/me").await;
    assert_eq!(
        [restored, status],
        [StatusCode::OK, StatusCode::UNAUTHORIZED]
    );
}

#[tokio::test]
async fn a_backup_this_server_cannot_write_down_is_refused_without_its_reason() {
    let (old, new) = (test_app(), test_app());
    let backup = backup_of(&old);
    new.sql(
        "CREATE TRIGGER sealed BEFORE INSERT ON users BEGIN SELECT RAISE(ABORT, 'sealed'); END",
    );

    let refused = restore(&new, IMPORT, backup, &[]).await;

    let why = json!({ "error": "internal error" });
    assert_eq!(refused, (StatusCode::INTERNAL_SERVER_ERROR, why));
}

#[tokio::test]
async fn a_downloaded_backup_opens_with_the_password_it_was_asked_with() {
    let t = test_app();
    let password = [("x-backup-password", "6b726f6d")];

    let export = "/api/admin/backup/export";
    let (_, headers, backup) = fetch(&t.app, export, Some(&t.token), &password).await;
    let (locked, _) = restore(&t, IMPORT, backup.to_vec(), &[]).await;
    let (opened, _) = restore(&t, IMPORT, backup.to_vec(), &password).await;

    let name = headers["content-disposition"].to_str().unwrap();
    assert!(
        name.starts_with("attachment; filename=\"kroma-backup-20"),
        "{name}"
    );
    assert_eq!(headers["cache-control"], "no-store");
    assert_eq!([locked, opened], [StatusCode::BAD_REQUEST, StatusCode::OK]);
}
