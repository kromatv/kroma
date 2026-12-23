use std::sync::{Arc, Mutex};

use kroma::axum::Json;
use kroma::axum::extract::State;
use kroma::axum::http::StatusCode;
use kroma::axum::routing::post;
use kroma::host::HostStorage as _;
use kroma::host::testing::StubHost;
use kroma::testing::serve;
use serde_json::{Value, json};

use crate::db;
use crate::downloads::test_support::host_over;
use crate::engine::remote::DOWNLOAD_CLIENT;

pub(crate) fn torrent(client_ref: &str, progress: f64, state: &str) -> Value {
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

pub(crate) fn without_files(torrent: &Value) -> Value {
    let mut listed = torrent.clone();
    listed["files"] = json!([]);
    listed
}

pub(crate) fn on_client(id: &str, status: &str, client_ref: &str) -> db::DownloadRow {
    db::DownloadRow {
        client_id: "qb".into(),
        client_ref: client_ref.into(),
        ..db::test_support::download(id, status, 1)
    }
}

#[derive(Clone, Default)]
pub(crate) struct Fake {
    pub(crate) held: Arc<Mutex<Vec<Value>>>,
    pub(crate) calls: Arc<Mutex<Vec<String>>>,
    pub(crate) batch: bool,
    pub(crate) broken_details: Option<&'static str>,
    pub(crate) refuses_removal: bool,
}

impl Fake {
    pub(crate) fn holding(held: Vec<Value>) -> Self {
        Self {
            held: Arc::new(Mutex::new(held)),
            batch: true,
            ..Self::default()
        }
    }

    pub(crate) fn now_holds(&self, held: Vec<Value>) {
        *self.held.lock().unwrap() = held;
    }

    pub(crate) fn calls(&self) -> Vec<String> {
        self.calls.lock().unwrap().clone()
    }

    fn heard(&self, call: String) {
        self.calls.lock().unwrap().push(call);
    }
}

async fn caps(State(fake): State<Fake>, Json(_): Json<Value>) -> Json<Result<Value, String>> {
    Json(Ok(json!({ "protocols": ["torrent"], "batch_status": fake.batch })))
}

async fn statuses(
    State(fake): State<Fake>,
    Json(call): Json<Value>,
) -> Json<Result<Vec<Value>, String>> {
    fake.heard("statuses".into());
    let wanted: Vec<String> = call["args"]["client_refs"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .map(str::to_ascii_lowercase)
        .collect();
    let found = fake
        .held
        .lock()
        .unwrap()
        .iter()
        .filter(|t| t["client_ref"].as_str().is_some_and(|r| wanted.contains(&r.to_ascii_lowercase())))
        .map(without_files)
        .collect();
    Json(Ok(found))
}

async fn status(
    State(fake): State<Fake>,
    Json(call): Json<Value>,
) -> Result<Json<Option<Value>>, StatusCode> {
    fake.heard("status".into());
    if call["args"]["client_ref"].as_str() == fake.broken_details {
        return Err(StatusCode::BAD_GATEWAY);
    }
    let found = fake
        .held
        .lock()
        .unwrap()
        .iter()
        .find(|t| t["client_ref"] == call["args"]["client_ref"])
        .cloned();
    Ok(Json(found))
}

async fn remove(State(fake): State<Fake>, Json(call): Json<Value>) -> Json<Result<(), String>> {
    let args = &call["args"];
    fake.heard(format!("remove {} {}", args["client_ref"], args["delete_data"]));
    if fake.refuses_removal {
        return Json(Err("the client refused".into()));
    }
    Json(Ok(()))
}

pub(crate) async fn holding(tag: &str, rows: &[db::DownloadRow], fake: &Fake) -> StubHost {
    let host = host_over(tag, rows);
    let client = db::DownloadClientRow {
        kind: "qbittorrent".into(),
        ..db::test_support::client("qb", 50, true, 1)
    };
    db::insert_download_client(host.store(), &client).unwrap();
    let router = kroma::axum::Router::new()
        .route("/_port/tv.kroma.torrents/client/caps", post(caps))
        .route("/_port/tv.kroma.torrents/client/statuses", post(statuses))
        .route("/_port/tv.kroma.torrents/client/status", post(status))
        .route("/_port/tv.kroma.torrents/client/remove", post(remove));
    let resolve = serve(router, fake.clone()).await;
    let (base, token) = resolve().expect("the fake engine is up");
    host.with_point(DOWNLOAD_CLIENT, Some("qbittorrent"), &base, &token)
}

pub(crate) fn row(host: &StubHost, id: &str) -> db::DownloadRow {
    let conn = host.db().get().unwrap();
    db::get_download(&conn, id).unwrap().unwrap()
}
