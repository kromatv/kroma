use std::sync::{Arc, Mutex};

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::post;
use kroma_module_sdk::host::HostStorage as _;
use kroma_module_sdk::host::testing::StubHost;
use kroma_module_sdk::testing::{blocking, serve};
use serde_json::{Value, json};

use crate::db;
use crate::downloads::test_support::{host_over, restarted};
use crate::engine::remote::DOWNLOAD_CLIENT;

type Calls = Arc<Mutex<Vec<String>>>;

fn torrent(client_ref: &str, progress: f64, state: &str) -> Value {
    json!({
        "client_ref": client_ref,
        "name": client_ref,
        "info_hash": client_ref,
        "progress": progress,
        "state": state,
        "down_bps": 100,
        "up_bps": 10,
        "peers": 3,
        "peers_seen": 5,
        "size_bytes": 1,
        "save_path": "/downloads",
        "files": [format!("{client_ref}/film.mkv")],
        "error": null,
    })
}

fn without_files(torrent: &Value) -> Value {
    let mut listed = torrent.clone();
    listed["files"] = json!([]);
    listed
}

fn downloading(id: &str, client_ref: &str) -> db::DownloadRow {
    db::DownloadRow {
        client_id: "qb".into(),
        client_ref: client_ref.into(),
        ..db::test_support::download(id, "downloading", 1)
    }
}

#[derive(Clone, Default)]
struct Fake {
    held: Vec<Value>,
    calls: Calls,
    batch: bool,
    broken_details: Option<&'static str>,
}

impl Fake {
    fn holding(held: Vec<Value>) -> Self {
        Self {
            held,
            batch: true,
            ..Self::default()
        }
    }

    fn calls(&self) -> Vec<String> {
        self.calls.lock().unwrap().clone()
    }
}

async fn caps(State(fake): State<Fake>, Json(_): Json<Value>) -> Json<Result<Value, String>> {
    Json(Ok(json!({ "protocols": ["torrent"], "batch_status": fake.batch })))
}

async fn statuses(
    State(fake): State<Fake>,
    Json(call): Json<Value>,
) -> Json<Result<Vec<Value>, String>> {
    fake.calls.lock().unwrap().push("statuses".into());
    let wanted = call["args"]["client_refs"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let found = fake
        .held
        .iter()
        .filter(|t| wanted.contains(&t["client_ref"]))
        .map(without_files)
        .collect();
    Json(Ok(found))
}

async fn status(
    State(fake): State<Fake>,
    Json(call): Json<Value>,
) -> Result<Json<Option<Value>>, StatusCode> {
    fake.calls.lock().unwrap().push("status".into());
    if call["args"]["client_ref"].as_str() == fake.broken_details {
        return Err(StatusCode::BAD_GATEWAY);
    }
    let found = fake
        .held
        .iter()
        .find(|t| t["client_ref"] == call["args"]["client_ref"])
        .cloned();
    Ok(Json(found))
}

async fn holding(tag: &str, rows: &[db::DownloadRow], fake: &Fake) -> StubHost {
    let host = host_over(tag, rows);
    let client = db::DownloadClientRow {
        kind: "qbittorrent".into(),
        ..db::test_support::client("qb", 50, true, 1)
    };
    db::insert_download_client(host.store(), &client).unwrap();
    let router = axum::Router::new()
        .route("/_port/tv.kroma.torrents/client/caps", post(caps))
        .route("/_port/tv.kroma.torrents/client/statuses", post(statuses))
        .route("/_port/tv.kroma.torrents/client/status", post(status));
    let resolve = serve(router, fake.clone()).await;
    let (base, token) = resolve().expect("the fake engine is up");
    host.with_point(DOWNLOAD_CLIENT, Some("qbittorrent"), &base, &token)
}

fn row(host: &StubHost, id: &str) -> db::DownloadRow {
    let conn = host.db().get().unwrap();
    db::get_download(&conn, id).unwrap().unwrap()
}

#[tokio::test]
async fn every_download_on_a_client_is_polled_in_one_call() {
    let rows = [downloading("d1", "aaa"), downloading("d2", "bbb")];
    let fake = Fake::holding(vec![
        torrent("aaa", 0.2, "downloading"),
        torrent("bbb", 0.4, "downloading"),
    ]);
    let host = holding("poll-one-call", &rows, &fake).await;

    let live = blocking(move || {
        let manager = restarted(&host);
        manager.tick(&host);
        manager.live_stats()
    })
    .await;

    assert_eq!(fake.calls(), ["statuses"]);
    assert_eq!(live.len(), 2);
    assert_eq!(live["d1"].down_bps, 100);
}

#[tokio::test]
async fn a_download_the_client_no_longer_holds_fails_as_disappeared() {
    let rows = [downloading("d1", "aaa"), downloading("d2", "gone")];
    let fake = Fake::holding(vec![torrent("aaa", 0.2, "downloading")]);
    let host = holding("poll-gone", &rows, &fake).await;

    let (kept, gone) = blocking(move || {
        restarted(&host).tick(&host);
        (row(&host, "d1"), row(&host, "d2"))
    })
    .await;

    assert_eq!(kept.status, "downloading");
    assert_eq!(gone.status, "failed");
    assert!(gone.error.unwrap_or_default().contains("disappeared"));
}

#[tokio::test]
async fn only_a_download_that_just_finished_is_asked_for_its_files() {
    let rows = [downloading("d1", "aaa"), downloading("d2", "bbb")];
    let fake = Fake::holding(vec![
        torrent("aaa", 1.0, "seeding"),
        torrent("bbb", 0.4, "downloading"),
    ]);
    let host = holding("poll-files", &rows, &fake).await;

    let (finished, contents) = blocking(move || {
        restarted(&host).tick(&host);
        let contents = db::download_contents(host.store(), "d1").unwrap();
        (row(&host, "d1"), contents)
    })
    .await;

    assert_eq!(fake.calls(), ["statuses", "status"]);
    assert_eq!(finished.status, "completed");
    assert_eq!(contents, ["aaa/film.mkv"]);
}

#[tokio::test]
async fn a_failed_detail_lookup_keeps_the_download_out_of_the_import_queue() {
    let fake = Fake {
        broken_details: Some("aaa"),
        ..Fake::holding(vec![torrent("aaa", 1.0, "seeding")])
    };
    let host = holding("poll-missing-files", &[downloading("d1", "aaa")], &fake).await;

    let (download, files) = blocking(move || {
        restarted(&host).tick(&host);
        (row(&host, "d1"), db::download_contents(host.store(), "d1").unwrap())
    })
    .await;

    assert_eq!(fake.calls(), ["statuses", "status"]);
    assert_eq!(download.status, "downloading");
    assert!(files.is_empty());
}

#[tokio::test]
async fn an_error_on_a_legacy_engine_leaves_other_rows_free_to_complete() {
    let rows = [downloading("d1", "aaa"), downloading("d2", "bbb")];
    let fake = Fake {
        batch: false,
        broken_details: Some("aaa"),
        ..Fake::holding(vec![torrent("bbb", 1.0, "seeding")])
    };
    let host = holding("poll-legacy-error", &rows, &fake).await;

    let (broken, healthy) = blocking(move || {
        restarted(&host).tick(&host);
        (row(&host, "d1"), row(&host, "d2"))
    })
    .await;

    assert_eq!(fake.calls(), ["status", "status"]);
    assert_eq!(broken.status, "downloading");
    assert_eq!(healthy.status, "completed");
}

#[tokio::test]
async fn a_client_that_does_not_answer_leaves_its_downloads_as_they_were() {
    let rows = [downloading("d1", "aaa")];
    let host = host_over("poll-down", &rows);
    let client = db::DownloadClientRow {
        kind: "qbittorrent".into(),
        ..db::test_support::client("qb", 50, true, 1)
    };
    db::insert_download_client(host.store(), &client).unwrap();
    let host = host.with_point(
        DOWNLOAD_CLIENT,
        Some("qbittorrent"),
        "http://127.0.0.1:1",
        "t",
    );

    let after = blocking(move || {
        let manager = restarted(&host);
        manager.tick(&host);
        (row(&host, "d1"), manager.live_stats())
    })
    .await;

    assert_eq!(after.0.status, "downloading");
    assert!(after.1.is_empty());
}
