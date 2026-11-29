//! The `download-grab` and `download-db` points this module answers: the grab
//! spec a consumer hands over, the ledger row it gets back, and the reads and
//! writes an import pass needs.

use axum::extract::State;
use axum::routing::post;
use axum::{Json, Router};
use serde::{Deserialize, Serialize};

use kroma_module_sdk::host::{HostStorage, port_reply};

use super::manager;
use crate::db::DownloadRow;
use crate::{DownloadDb, GrabSpec, TorrentFileEntry};

pub const DOWNLOAD_GRAB: &str = "tv.kroma.torrents/grab";

pub const DOWNLOAD_DB: &str = "tv.kroma.torrents/db";

pub fn routes<S: HostStorage + Clone + Send + Sync + 'static>() -> Router<S> {
    Router::new()
        .route("/_port/tv.kroma.torrents/grab/grab", post(grab::<S>))
        .route(
            "/_port/tv.kroma.torrents/grab/list-files",
            post(list_files::<S>),
        )
        .route(
            "/_port/tv.kroma.torrents/grab/gate-open",
            post(gate_open::<S>),
        )
        .route("/_port/tv.kroma.torrents/grab/held", post(held::<S>))
        .route(
            "/_port/tv.kroma.torrents/grab/activate",
            post(activate::<S>),
        )
        .route(
            "/_port/tv.kroma.torrents/grab/drop-data",
            post(drop_data::<S>),
        )
        .route(
            "/_port/tv.kroma.torrents/db/completed",
            post(completed::<S>),
        )
        .route(
            "/_port/tv.kroma.torrents/db/mark-imported",
            post(mark_imported::<S>),
        )
        .route(
            "/_port/tv.kroma.torrents/db/set-status",
            post(set_status::<S>),
        )
}

fn ledger<S: HostStorage>(host: &S) -> DownloadDb {
    DownloadDb::new(host.db().clone())
}

async fn grab<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
    Json(spec): Json<GrabSpec>,
) -> Json<Result<DownloadRow, String>> {
    port_reply(move || manager(&host)?.grab(&host, spec)).await
}

#[derive(Deserialize)]
struct MagnetReq {
    magnet_or_url: String,
}

async fn list_files<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
    Json(req): Json<MagnetReq>,
) -> Json<Result<Vec<TorrentFileEntry>, String>> {
    port_reply(move || manager(&host)?.list_files(&host, &req.magnet_or_url)).await
}

// Not fallible: a closed gate and an absent manager both mean "do not grab".
async fn gate_open<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
) -> Json<bool> {
    let open = kroma_module_sdk::host::run_blocking(move || {
        manager(&host).is_ok_and(|m| m.takes_grabs())
    })
    .await
    .unwrap_or(false);
    Json(open)
}

async fn held<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
) -> Json<Vec<String>> {
    Json(manager(&host).map(|m| m.held_protocols()).unwrap_or_default())
}

#[derive(Deserialize)]
struct IdReq {
    id: String,
}

async fn activate<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
    Json(req): Json<IdReq>,
) -> Json<Result<bool, String>> {
    port_reply(move || {
        let manager = manager(&host)?;
        let Some(row) = ledger(&host).get(&req.id)? else {
            return Ok(false);
        };
        manager.activate(&host, &row);
        Ok(true)
    })
    .await
}

async fn drop_data<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
    Json(req): Json<IdReq>,
) -> Json<Result<bool, String>> {
    port_reply(move || {
        let manager = manager(&host)?;
        let Some(row) = ledger(&host).get(&req.id)? else {
            return Ok(false);
        };
        manager.drop_later(&row.id)?;
        Ok(true)
    })
    .await
}

#[derive(Serialize)]
struct CompletedRow {
    #[serde(flatten)]
    row: DownloadRow,
    content_rel_paths: Vec<String>,
}

async fn completed<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
) -> Json<Result<Vec<CompletedRow>, String>> {
    port_reply(move || {
        ledger(&host)
            .completed()?
            .into_iter()
            .filter_map(|row| match completed_contents(&host, &row) {
                Ok(Some(content_rel_paths)) => Some(Ok(CompletedRow { row, content_rel_paths })),
                Ok(None) => None,
                Err(e) => Some(Err(e)),
            })
            .collect()
    })
    .await
}

fn completed_contents(
    host: &impl HostStorage,
    row: &DownloadRow,
) -> anyhow::Result<Option<Vec<String>>> {
    let paths = crate::db::download_contents(host.store(), &row.id)?;
    if !paths.is_empty()
        || row.client_ref.is_empty()
        || crate::engine::protocol_or_torrent(&row.protocol) != crate::engine::TORRENT
    {
        return Ok(Some(paths));
    }
    match refresh_completed_contents(host, row) {
        Ok(Some(paths)) if !paths.is_empty() => {
            crate::db::set_download_contents(host.store(), &row.id, &paths)?;
            Ok(Some(paths))
        }
        Ok(_) => Ok(None),
        Err(e) => {
            tracing::debug!(id = %row.id, error = %format!("{e:#}"), "completed torrent files unavailable");
            Ok(None)
        }
    }
}

fn refresh_completed_contents(
    host: &impl HostStorage,
    row: &DownloadRow,
) -> anyhow::Result<Option<Vec<String>>> {
    let client = {
        let conn = host.store().get()?;
        crate::db::get_download_client(&conn, &row.client_id)?
    };
    let Some(client) = client else {
        return Ok(None);
    };
    let status = manager(host)?.engine_for(&client)?.status(&row.client_ref)?;
    Ok(status.map(|status| status.files))
}

#[derive(Deserialize)]
struct ImportedReq {
    id: String,
    paths: Vec<String>,
    now_ms: i64,
}

async fn mark_imported<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
    Json(req): Json<ImportedReq>,
) -> Json<Result<(), String>> {
    port_reply(move || ledger(&host).mark_imported(&req.id, &req.paths, req.now_ms)).await
}

#[derive(Deserialize)]
struct StatusReq {
    id: String,
    status: String,
    #[serde(default)]
    error: Option<String>,
}

async fn set_status<S: HostStorage + Clone + Send + Sync + 'static>(
    State(host): State<S>,
    Json(req): Json<StatusReq>,
) -> Json<Result<bool, String>> {
    port_reply(move || ledger(&host).set_status(&req.id, &req.status, req.error.as_deref())).await
}

#[cfg(test)]
mod tests;
