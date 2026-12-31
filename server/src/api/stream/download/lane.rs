//! A download carried by several connections at once.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, FromRequestParts, Path, Query, State};
use axum::http::{HeaderMap, StatusCode, Version};
use axum::response::Response;
use kroma_media::offline::{Lane, Recipe};
use serde::Deserialize;

use super::recipe::{downloadable, recipe_of};
use super::told::told;
use super::{name, DownloadQuery};
use crate::api::error::json_error;
use crate::api::stream::byte_sink;
use crate::api::visibility::AuthViewer;
use crate::boot::own_connection::only_on_its_own;
use crate::infra::metrics::ByteSink;
use crate::model::flags::Flag;
use crate::services::flags;
use crate::state::SharedState;

/// `?lane=` is which of the `?lanes=` connections this one is, from 0 on, and
/// `?stripe=` how many bytes each takes before the next one's turn.
#[derive(Debug, Deserialize)]
pub struct Cut {
    lane: usize,
    lanes: usize,
    stripe: u64,
}

/// Which lane of which download, and who asks for it.
#[derive(FromRequestParts)]
#[from_request(state(SharedState))]
pub struct AskedLane {
    viewer: AuthViewer,
    id: Path<String>,
    download: Query<DownloadQuery>,
    cut: Query<Cut>,
    addr: ConnectInfo<SocketAddr>,
    version: Version,
    headers: HeaderMap,
}

/// `GET /api/items/:id/download/lane?lane=0&lanes=4&stripe=4194304` (and the query of
/// the download itself) → what one of several connections carries of the download
/// [`download_item`](super::download_item) sends whole: its blocks of `stripe` bytes,
/// each lane taking one in turn. A lane has its own `ETag` and goes on from any of its
/// bytes, even while the file is made, which is chunked then. `404` for a viewer whose
/// downloads stay on one connection, `503` while there is no file to cut, and over
/// HTTP/2 the client is told to ask again over HTTP/1.1.
pub async fn download_lane(
    State(state): State<SharedState>,
    asked: AskedLane,
) -> Result<Response, Response> {
    let AuthViewer(viewer) = asked.viewer;
    if !flags::is_on(&state, Flag::ParallelDownloads, &viewer.user) {
        return Err(json_error(StatusCode::NOT_FOUND, "downloads are not cut here"));
    }
    only_on_its_own(asked.version)?;
    let lane = asked.cut.0.lane()?;
    let source = downloadable(&state, &viewer, asked.id.0).await?;
    let recipe = recipe_of(&state, &source, &asked.download).await?;
    let sink = byte_sink(&state, &asked.headers, &asked.addr);
    let mut sent = sent(&state, (recipe, lane), (&asked.headers, sink)).await?;
    if sent.status().is_success() {
        name(&mut sent, &source.item.title);
    }
    Ok(told(sent, &asked.headers))
}

impl Cut {
    fn lane(self) -> Result<Lane, Response> {
        Lane::new((self.lane, self.lanes), self.stripe)
            .ok_or_else(|| json_error(StatusCode::BAD_REQUEST, "a download is not cut that way"))
    }
}

async fn sent(
    state: &SharedState,
    (recipe, lane): (Recipe, Lane),
    asked: (&HeaderMap, ByteSink),
) -> Result<Response, Response> {
    let prepared = &state.downloads.prepared;
    if let Some(follow) = prepared.follow(recipe.clone()).await {
        return Ok(follow.stream_lane(lane, asked));
    }
    let made = prepared.ready(recipe).await;
    let made = made.ok_or_else(|| {
        json_error(StatusCode::SERVICE_UNAVAILABLE, "this download is not made yet")
    })?;
    Ok(made.stream_lane(lane, asked).await)
}
