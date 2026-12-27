use std::path::Path;

use axum::http::StatusCode;
use rusqlite::Connection;
use serde_json::json;

use super::libraries::restore;
use crate::api::test_support::test_app;

const MODULE: &str = "tv.kroma.torrents";

fn a_module_with_a_download(data_dir: &Path) {
    let folder = data_dir.join("databases").join(MODULE);
    std::fs::create_dir_all(&folder).unwrap();
    Connection::open(folder.join("module.sqlite"))
        .unwrap()
        .execute_batch("CREATE TABLE downloads (id TEXT); INSERT INTO downloads VALUES ('heat');")
        .unwrap();
}

#[tokio::test]
async fn a_restore_names_the_modules_whose_data_this_server_could_not_take() {
    let source = test_app();
    a_module_with_a_download(&source.state.config.data_dir);
    let backup =
        crate::services::backup::export(&source.state.db, &source.state.config.data_dir, None)
            .unwrap();
    let target = test_app();

    let (status, answer) = restore(&target, "/api/admin/backup/import", backup, &[]).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer["leftOut"], json!([MODULE]));
    assert_eq!(answer["rescanStarted"], json!(true));
}
