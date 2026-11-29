//! Every route the ledger port mounts, answered against a real migrated store.

use super::*;

#[tokio::test]
async fn every_route_is_mounted_where_a_consumer_calls_it() {
    for (path, body) in [
        (
            "/_port/tv.kroma.torrents/grab/grab",
            json!({ "kind": "movie", "tmdb_id": 1, "release_title": "R", "magnet_or_url": "m" }),
        ),
        (
            "/_port/tv.kroma.torrents/grab/list-files",
            json!({ "magnet_or_url": "magnet:?xt=1" }),
        ),
        ("/_port/tv.kroma.torrents/grab/gate-open", json!({})),
        (
            "/_port/tv.kroma.torrents/grab/activate",
            json!({ "id": "d1" }),
        ),
        (
            "/_port/tv.kroma.torrents/grab/drop-data",
            json!({ "id": "d1" }),
        ),
        ("/_port/tv.kroma.torrents/db/completed", json!({})),
        (
            "/_port/tv.kroma.torrents/db/mark-imported",
            json!({ "id": "d1", "paths": [], "now_ms": 1 }),
        ),
        (
            "/_port/tv.kroma.torrents/db/set-status",
            json!({ "id": "d1", "status": "failed" }),
        ),
    ] {
        let (status, _) = call(path, body).await;
        assert_eq!(status, StatusCode::OK, "{path}");
    }
}

#[tokio::test]
async fn the_gate_reads_closed_when_no_manager_is_running() {
    let (status, answer) = call("/_port/tv.kroma.torrents/grab/gate-open", json!({})).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer, json!(false));
}

#[tokio::test]
async fn a_grab_with_no_manager_says_so_instead_of_panicking() {
    let (status, answer) = call(
        "/_port/tv.kroma.torrents/grab/grab",
        json!({ "kind": "movie", "tmdb_id": 603, "release_title": "R", "magnet_or_url": "m" }),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let err = answer["Err"].as_str().expect("an Err envelope");
    assert!(err.contains("not running yet"), "{err}");
}

#[tokio::test]
async fn the_ledger_reads_work_without_a_manager() {
    let (_, completed) = call("/_port/tv.kroma.torrents/db/completed", json!({})).await;
    assert_eq!(completed["Ok"], json!([]));

    let (_, flipped) = call(
        "/_port/tv.kroma.torrents/db/set-status",
        json!({ "id": "nobody", "status": "failed", "error": "why" }),
    )
    .await;
    assert_eq!(flipped["Ok"], json!(false), "no row has that id");
}

#[tokio::test]
async fn a_lifecycle_call_for_a_row_that_is_gone_is_false_rather_than_an_error() {
    let host = with_manager(migrated_host());

    let (_, answer) = post(
        host,
        "/_port/tv.kroma.torrents/grab/activate",
        json!({ "id": "ghost" }),
    )
    .await;

    assert_eq!(answer["Ok"], json!(false));
}

#[tokio::test]
async fn activating_a_row_the_ledger_holds_reaches_the_manager() {
    let host = with_manager(migrated_host());
    seed_row(&host, "d1");

    let (_, answer) = post(
        host.clone(),
        "/_port/tv.kroma.torrents/grab/activate",
        json!({ "id": "d1" }),
    )
    .await;

    let conn = host.db().get().unwrap();
    let row = crate::db::get_download(&conn, "d1").unwrap().unwrap();
    assert_eq!(answer["Ok"], json!(true));
    assert_eq!(row.status, "failed");
    assert_eq!(row.error.as_deref(), Some("download client unavailable"));
}

#[tokio::test]
async fn dropping_the_data_of_a_row_that_is_gone_is_false_rather_than_an_error() {
    let host = with_manager(migrated_host());

    let (_, answer) = post(
        host,
        "/_port/tv.kroma.torrents/grab/drop-data",
        json!({ "id": "ghost" }),
    )
    .await;

    assert_eq!(answer["Ok"], json!(false));
}

#[tokio::test]
async fn dropping_the_data_of_a_row_leaves_the_row_in_the_ledger() {
    let host = with_manager(migrated_host());
    seed_row(&host, "d1");

    let (_, answer) = post(
        host.clone(),
        "/_port/tv.kroma.torrents/grab/drop-data",
        json!({ "id": "d1" }),
    )
    .await;

    let conn = host.db().get().unwrap();
    assert_eq!(answer["Ok"], json!(true));
    assert!(crate::db::get_download(&conn, "d1").unwrap().is_some());
}

#[tokio::test]
async fn dropping_the_data_is_owed_to_the_monitor_rather_than_asked_of_the_client() {
    let removes = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let host = with_manager(client_that_counts_removes(Arc::clone(&removes)).await);
    let row = DownloadRow {
        client_id: "qb".into(),
        client_ref: "abc".into(),
        ..row_with_id("d1")
    };
    crate::db::insert_download(host.db(), &row).unwrap();

    post(
        host.clone(),
        "/_port/tv.kroma.torrents/grab/drop-data",
        json!({ "id": "d1" }),
    )
    .await;

    let owed = crate::db::deferred_drops(&host.store().get().unwrap()).unwrap();
    assert_eq!(owed, ["d1"]);
    assert_eq!(removes.load(std::sync::atomic::Ordering::SeqCst), 0);
}

#[tokio::test]
async fn a_failed_cleanup_write_keeps_the_import_retryable() {
    let host = with_manager(migrated_host());
    seed_row(&host, "d1");
    crate::db::set_download_status(host.db(), "d1", "completed", None).unwrap();
    host.store().get().unwrap().execute_batch("DROP TABLE deferred_drops").unwrap();

    let (_, answer) = post(
        host.clone(),
        "/_port/tv.kroma.torrents/grab/drop-data",
        json!({ "id": "d1" }),
    )
    .await;

    assert!(answer["Err"].as_str().unwrap().contains("deferred_drops"));
    let conn = host.db().get().unwrap();
    assert_eq!(crate::db::get_download(&conn, "d1").unwrap().unwrap().status, "completed");
}

async fn client_that_counts_removes(removes: Arc<std::sync::atomic::AtomicUsize>) -> DbHost {
    let host = migrated_host();
    let client = crate::db::DownloadClientRow {
        kind: "qbittorrent".into(),
        ..crate::db::test_support::client("qb", 50, true, 1)
    };
    crate::db::insert_download_client(host.store(), &client).unwrap();
    let remove = move |axum::Json(_): axum::Json<serde_json::Value>| {
        removes.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        async { axum::Json(Ok::<(), String>(())) }
    };
    let router = axum::Router::new().route(
        "/_port/tv.kroma.torrents/client/remove",
        axum::routing::post(remove),
    );
    let resolve = kroma_module_sdk::testing::serve(router, ()).await;
    let (base, token) = resolve().expect("the fake engine is up");
    host.with_point(
        crate::engine::remote::DOWNLOAD_CLIENT,
        Some("qbittorrent"),
        &base,
        &token,
    )
}

#[tokio::test]
async fn a_malformed_body_is_rejected_by_the_extractor() {
    let (status, _) = call(
        "/_port/tv.kroma.torrents/db/mark-imported",
        json!({ "id": "d1" }),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);

    let (status, _) = call("/_port/tv.kroma.torrents/grab/list-files", json!({})).await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn a_completed_row_names_the_files_the_torrent_itself_holds() {
    let host = migrated_host();
    seed_row(&host, "d1");
    crate::db::set_download_contents(
        host.store(),
        "d1",
        &[
            "Pack/The.Matrix.mkv".to_string(),
            "Pack/sample.mkv".to_string(),
        ],
    )
    .unwrap();
    crate::db::update_download_progress(host.db(), "d1", "completed", 1.0, None, None).unwrap();

    let (_, answer) = post(host, "/_port/tv.kroma.torrents/db/completed", json!({})).await;

    assert_eq!(
        answer["Ok"][0]["content_rel_paths"],
        json!(["Pack/The.Matrix.mkv", "Pack/sample.mkv"])
    );
}

#[tokio::test]
async fn a_completed_legacy_torrent_waits_if_its_file_list_cannot_be_recovered() {
    let host = migrated_host();
    let completed = DownloadRow {
        client_ref: "r1".into(),
        status: "completed".into(),
        ..row_with_id("d1")
    };
    crate::db::insert_download(host.db(), &completed).unwrap();

    let (_, answer) = post(host, "/_port/tv.kroma.torrents/db/completed", json!({})).await;

    assert_eq!(answer["Ok"], json!([]));
}

#[tokio::test]
async fn a_completed_row_whose_engine_named_no_file_carries_an_empty_list() {
    let host = migrated_host();
    seed_row(&host, "d1");
    crate::db::update_download_progress(host.db(), "d1", "completed", 1.0, None, None).unwrap();

    let (_, answer) = post(host, "/_port/tv.kroma.torrents/db/completed", json!({})).await;

    assert_eq!(answer["Ok"][0]["content_rel_paths"], json!([]));
}
