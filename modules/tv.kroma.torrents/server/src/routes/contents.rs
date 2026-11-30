//! `GET /downloads/{id}/contents` what a queued torrent actually holds.

use kroma::axum::extract::State;
use kroma::axum::http::StatusCode;
use kroma::axum::response::{IntoResponse, Response};
use kroma::axum::routing::get;
use kroma::axum::{Json, Router};
use kroma::host::{AuthUser, HostStorage};
use kroma::{Ctx, Error, Host};

use super::require_downloads;
use crate::db;
use crate::{DownloadManager, TorrentContentsView, TorrentFileEntry, TorrentFileView};

pub fn plain() -> Router<Host> {
    Router::new().route("/downloads/episodes", get(episodes::<Host>))
}

#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpisodesParams {
    tmdb_id: u64,
    season: u32,
}

/// `GET /downloads/episodes?tmdbId=&season=` what the provider calls each
/// episode of one season, so a file list reads as episodes rather than as
/// filenames. Best-effort: an empty list is "nothing to add".
pub async fn episodes<S: HostStorage + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
    kroma::axum::extract::Query(params): kroma::axum::extract::Query<EpisodesParams>,
) -> Result<Response, Response> {
    require_downloads(&user).map_err(IntoResponse::into_response)?;
    Ok(Json(state.metadata_episodes(params.tmdb_id, params.season)).into_response())
}

#[kroma::get("/downloads/{id}/contents")]
pub async fn contents(ctx: Ctx, user: kroma::User, id: String) -> kroma::Result<TorrentContentsView> {
    require_downloads(&user)?;
    let ledger = (**ctx).db().clone();
    let row = kroma::blocking(move || {
        let conn = ledger.get()?;
        Ok(db::get_download(&conn, &id)?)
    })
        .await?
        .ok_or_else(|| Error::not_found("error.downloadNotFound"))?;
    let manager = ctx.state::<DownloadManager>()?;
    let entries = kroma::blocking(move || Ok(manager.list_files(&*ctx, &row.magnet_or_url)?))
        .await
        .map_err(|_| Error::new(StatusCode::BAD_GATEWAY, "could not read the torrent"))?;
    Ok(contents_of(&entries))
}

fn contents_of(entries: &[TorrentFileEntry]) -> TorrentContentsView {
    let sized: Vec<(String, u64)> = entries
        .iter()
        .map(|e| (e.path.clone(), e.size_bytes))
        .collect();
    let content = kroma_scene::classify(&sized);
    let files = entries
        .iter()
        .zip(content.files.iter())
        .map(|(entry, read)| TorrentFileView {
            index: entry.index,
            path: entry.path.clone(),
            size_bytes: entry.size_bytes,
            is_video: read.is_video,
            season: read.season,
            episode: read.episode,
        })
        .collect();
    TorrentContentsView {
        kind: serde_json::to_value(content.kind)
            .ok()
            .and_then(|v| v.as_str().map(str::to_string))
            .unwrap_or_else(|| "unknown".into()),
        seasons: content.seasons,
        files,
    }
}
