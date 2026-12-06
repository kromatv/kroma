use axum::http::StatusCode;

use crate::api::test_support::{get, seed_session, test_app, upload};
use crate::db;
use crate::model::Permission;
use crate::services::jobs::JobKey;

#[tokio::test]
async fn a_cron_override_in_a_backup_is_in_force_as_soon_as_it_is_restored() {
    let source = test_app();
    db::upsert_job_schedule(&source.state.db, "cache.cleanup", Some("0 6 * * *"), true).unwrap();
    let backup =
        crate::services::backup::export(&source.state.db, &source.state.config.data_dir, None)
            .unwrap();
    let target = test_app();

    let status = upload(
        &target.app,
        "/api/admin/backup/import",
        &target.token,
        backup,
    )
    .await;

    let job = target
        .state
        .jobs
        .detail(&target.state, JobKey("cache.cleanup"))
        .unwrap();
    assert_eq!(status, StatusCode::OK);
    assert_eq!(job.info.schedule.as_deref(), Some("0 6 * * *"));
}

#[tokio::test]
async fn an_account_without_users_manage_can_neither_export_nor_restore_a_backup() {
    let t = test_app();
    let (keeper_id, keeper) = seed_session(
        &t.state,
        "keeper@test.dev",
        "keeper",
        &[Permission::Playback, Permission::SettingsManage],
    );
    db::update_user_permissions(&t.state.db, &keeper_id, &[Permission::UsersManage]).unwrap();
    let backup =
        crate::services::backup::export(&t.state.db, &t.state.config.data_dir, None).unwrap();
    db::update_user_permissions(&t.state.db, &keeper_id, &[Permission::SettingsManage]).unwrap();

    let (exported, _) = get(&t.app, "/api/admin/backup/export", Some(&keeper)).await;
    let restored = upload(&t.app, "/api/admin/backup/import", &keeper, backup).await;

    let after = db::user_by_id(&t.state.db, &keeper_id).unwrap().unwrap();
    assert_eq!(exported, StatusCode::FORBIDDEN);
    assert_eq!(restored, StatusCode::FORBIDDEN);
    assert_eq!(after.permissions, [Permission::SettingsManage]);
}
