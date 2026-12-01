use kroma::host::HostStorage as _;
use kroma::prelude::*;
use kroma::testing::TestApp;
use serde_json::json;

use super::app;
use crate::db::test_support::{client, download};
use crate::db::{self, EMBEDDED_CLIENT_ID};

fn with_download(status: &str) -> TestApp {
    let app = app(Permission::RequestsManage);
    db::insert_download(app.host().db(), &download("d1", status, 1)).unwrap();
    app
}

fn status_of(app: &TestApp) -> String {
    let conn = app.host().db().get().unwrap();
    db::get_download(&conn, "d1").unwrap().unwrap().status
}

#[tokio::test]
async fn an_imported_download_is_imported_again_without_downloading_it_again() {
    let app = with_download("imported");

    let retried = app.post("/downloads/d1/retry", json!({})).await;

    retried.expect(204);
    assert_eq!(status_of(&app), "completed");
    assert_eq!(app.host().jobs(), [("acquisition.import", "retry-import")]);
}

#[tokio::test]
async fn a_completed_download_asks_for_its_import_again() {
    let app = with_download("completed");

    let retried = app.post("/downloads/d1/retry", json!({})).await;

    retried.expect(204);
    assert_eq!(status_of(&app), "completed");
    assert_eq!(app.host().jobs(), [("acquisition.import", "retry-import")]);
}

#[tokio::test]
async fn a_failed_download_goes_back_to_the_queue() {
    let app = with_download("failed");
    db::insert_download_client(app.host().store(), &client(EMBEDDED_CLIENT_ID, 0, true, 1))
        .unwrap();

    let retried = app.post("/downloads/d1/retry", json!({})).await;

    retried.expect(204);
    assert_eq!(status_of(&app), "queued");
}

#[tokio::test]
async fn a_failed_download_whose_client_is_gone_cannot_be_retried() {
    let app = with_download("failed");

    let retried = app.post("/downloads/d1/retry", json!({})).await;

    assert_eq!(retried.status(), StatusCode::BAD_REQUEST);
}
