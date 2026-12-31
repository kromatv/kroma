//! The short clip a title plays when someone stops on it.

use std::net::SocketAddr;
use std::path::PathBuf;

use axum::extract::{ConnectInfo, FromRequestParts, Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use kroma_media::preview::{joined, Format};
use kroma_media::stream::{stream_file, stream_made_from};
use serde::Deserialize;

use super::byte_sink;
use crate::api::error::json_error;
use crate::api::media_ticket::{MediaViewer, TicketQuery};
use crate::api::util::query;
use crate::api::visibility::{gate, item_in_scope, Title};
use crate::db;
use crate::model::flags::Flag;
use crate::model::MediaItem;
use crate::services::flags;
use crate::state::SharedState;

pub(super) const NOT_KEPT: HeaderValue = HeaderValue::from_static("no-store");
const KEPT_A_DAY: HeaderValue = HeaderValue::from_static("private, max-age=86400");

#[derive(Debug, Deserialize)]
pub struct PreviewQuery {
    #[serde(default)]
    pub(super) av1: bool,
    pub(super) audio: Option<String>,
    #[serde(default)]
    quiet: bool,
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
    pub(super) viewer: MediaViewer,
    id: Path<String>,
    pub(super) wanted: Query<PreviewQuery>,
    pub(super) ticket: Query<TicketQuery>,
    pub(super) addr: ConnectInfo<SocketAddr>,
    pub(super) headers: HeaderMap,
}

impl Asked {
    /// The title whose clip is asked for.
    pub(super) async fn item(&self, state: &SharedState) -> Result<MediaItem, Response> {
        item_in_scope(state, &self.viewer.0, self.id.0.clone()).await
    }

    /// The opening episode of the show whose clip is asked for.
    pub(super) async fn opening(&self, state: &SharedState) -> Result<MediaItem, Response> {
        let id = self.id.0.clone();
        gate(state, &self.viewer.0, Title::Show(&id)).await?;
        let opening = query(&state.db, move |pool| match db::opening_episode(&pool, &id)? {
            Some(episode) => db::get_item(&pool, &episode),
            None => Ok(None),
        });
        opening.await?.ok_or_else(|| self.no_clip())
    }

    /// What answers a title that has no clip: 404, or an empty 204 with `?quiet=true`,
    /// for a browser, which writes each 404 in its console.
    pub(super) fn no_clip(&self) -> Response {
        match self.wanted.quiet {
            true => (StatusCode::NO_CONTENT, [(header::CACHE_CONTROL, NOT_KEPT)]).into_response(),
            false => not_made(),
        }
    }
}

/// `GET /api/items/:id/preview` → the title's clip, in AV1 with `?av1=true` where
/// there is one, in H.264 otherwise, and heard in the language `?audio=` names
/// when the film speaks it, else in its default one. 404 until it is made, or 204 with
/// `?quiet=true`.
pub async fn item_preview(
    State(state): State<SharedState>,
    asked: Asked,
) -> Result<Response, Response> {
    let item = asked.item(&state).await?;
    Ok(clip(&state, &item, &asked).await)
}

/// `GET /api/shows/:id/preview` → [`item_preview`] of the show's opening episode.
pub async fn show_preview(
    State(state): State<SharedState>,
    asked: Asked,
) -> Result<Response, Response> {
    let episode = asked.opening(&state).await?;
    Ok(clip(&state, &episode, &asked).await)
}

async fn clip(state: &SharedState, item: &MediaItem, asked: &Asked) -> Response {
    if !flags::is_on(state, Flag::PreviewClips, &asked.viewer.0.user) {
        return asked.no_clip();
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
        return asked.no_clip();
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

pub(super) fn not_made() -> Response {
    json_error(StatusCode::NOT_FOUND, "no preview")
}
