use axum::http::StatusCode;

use super::libraries::restore;
use crate::api::test_support::test_app;

#[tokio::test]
async fn whoever_restores_their_old_server_on_a_new_one_stays_signed_in() {
    let old = test_app();
    let backup =
        crate::services::backup::export(&old.state.db, &old.state.config.data_dir, None).unwrap();
    let new = test_app();

    let (restored, _) = restore(&new, "/api/admin/backup/import", backup, &[]).await;

    let (status, me) = new.signed_in(&new.token).get("/api/auth/me").await;
    assert_ne!(old.user_id, new.user_id);
    assert_eq!([restored, status], [StatusCode::OK, StatusCode::OK]);
    assert_eq!(me["user"]["id"], old.user_id.as_str());
}
