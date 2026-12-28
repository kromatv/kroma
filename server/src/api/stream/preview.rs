//! The short clip a title plays when someone stops on it.

use std::net::SocketAddr;
use std::path::PathBuf;

use axum::extract::{ConnectInfo, FromRequestParts, Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::Response;
use kroma_media::preview::{joined, Format};
use kroma_media::stream::{stream_file, stream_made_from};
use serde::Deserialize;

use super::byte_sink;
use crate::api::error::json_error;
use crate::api::media_ticket::MediaViewer;
use crate::api::util::query;
use crate::api::visibility::{gate, item_in_scope, Title};
use crate::db;
use crate::model::flags::Flag;
use crate::model::MediaItem;
use crate::services::flags;
use crate::state::SharedState;

const KEPT_A_DAY: HeaderValue = HeaderValue::from_static("private, max-age=86400");

#[derive(Debug, Deserialize)]
pub struct PreviewQuery {
    #[serde(default)]
    av1: bool,
    audio: Option<String>,
}

impl PreviewQuery {
    fn format(&self) -> Format {
        match self.av1 {
            true => Format::AV1,
            false => Format::H264,
        }
    }
}

/// The clip a viewer asks for, and who asks.
#[derive(FromRequestParts)]
#[from_request(state(SharedState))]
pub struct Asked {
    viewer: MediaViewer,
    id: Path<String>,
    wanted: Query<PreviewQuery>,
    addr: ConnectInfo<SocketAddr>,
    headers: HeaderMap,
}

/// `GET /api/items/:id/preview` → the title's clip, in AV1 with `?av1=true` where
/// there is one, in H.264 otherwise, and heard in the language `?audio=` names
/// when the film speaks it, else in its default one. 404 until it is made.
pub async fn item_preview(
    State(state): State<SharedState>,
    asked: Asked,
) -> Result<Response, Response> {
    let item = item_in_scope(&state, &asked.viewer.0, asked.id.0.clone()).await?;
    Ok(clip(&state, &item, &asked).await)
}

/// `GET /api/shows/:id/preview` → [`item_preview`] of the show's opening episode.
pub async fn show_preview(
    State(state): State<SharedState>,
    asked: Asked,
) -> Result<Response, Response> {
    let id = asked.id.0.clone();
    gate(&state, &asked.viewer.0, Title::Show(&id)).await?;
    let opening = query(&state.db, move |pool| match db::opening_episode(&pool, &id)? {
        Some(episode) => db::get_item(&pool, &episode),
        None => Ok(None),
    });
    let episode = opening.await?.ok_or_else(not_made)?;
    Ok(clip(&state, &episode, &asked).await)
}

async fn clip(state: &SharedState, item: &MediaItem, asked: &Asked) -> Response {
    if !flags::is_on(state, Flag::PreviewClips, &asked.viewer.0.user) {
        return not_made();
    }
    let previews = state.previews();
    let picture = previews.file(&item.id, asked.wanted.format());
    let sound = previews.sound(item, asked.wanted.audio.as_deref());
    let sink = byte_sink(state, &asked.headers, &asked.addr);
    let mut response = match heard(&picture, sound).await {
        Some(clip) => stream_made_from((&picture, clip), &asked.headers, sink).await,
        None => stream_file(&picture, &asked.headers, sink).await,
    };
    if response.status() == StatusCode::NOT_FOUND {
        return not_made();
    }
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, KEPT_A_DAY);
    response
}

async fn heard(picture: &PathBuf, sound: Option<PathBuf>) -> Option<Vec<u8>> {
    let sound = tokio::fs::read(sound?).await.ok()?;
    joined(&tokio::fs::read(picture).await.ok()?, &sound)
}

fn not_made() -> Response {
    json_error(StatusCode::NOT_FOUND, "no preview")
}
