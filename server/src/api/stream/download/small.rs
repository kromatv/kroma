use std::path::PathBuf;

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::Json;
use kroma_engine::services::offline::small::{ask, source_of};
use kroma_media::hls::{declares, Light};
use kroma_media::offline::small::{Offer, Source, Standing};
use kroma_media::offline::{Recipe, Shrunk, Video};
use serde::Serialize;

use super::audio_args::kept_tracks;
use super::prepare::PreparedDownload;
use super::recipe::{downloadable, Downloadable};
use super::DownloadQuery;
use crate::api::error::json_error;
use crate::api::util::{blocking, query};
use crate::api::visibility::{AuthViewer, Viewer};
use crate::db::small_downloads;
use crate::model::MediaItem;
use crate::state::SharedState;

/// What the smaller download of a title would be.
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct SmallOffer {
    /// Whether this server can make one worth the wait.
    pub offered: bool,
    /// About what it weighs.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bytes: Option<u64>,
    /// About how many minutes the server needs for it while nobody watches,
    /// absent until it has measured itself on a title.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub minutes: Option<u64>,
    /// Whether it is made as soon as it is asked for, and sent while it is made. One
    /// that waits for whoever watches is not.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub now: bool,
}

impl From<Offer> for SmallOffer {
    fn from(offer: Offer) -> Self {
        Self {
            offered: true,
            bytes: Some(offer.bytes),
            minutes: offer.takes.map(|takes| takes.as_secs().div_ceil(60)),
            now: false,
        }
    }
}

/// `GET /api/items/:id/download/small` (the download's own `?audio=` and
/// `?video=`) → whether this server can make a smaller download of the title,
/// about how much it would weigh and how long it would take, and whether it is
/// made at once.
pub async fn small_offer(
    (State(state), AuthViewer(viewer)): (State<SharedState>, AuthViewer),
    Path(id): Path<String>,
    Query(q): Query<DownloadQuery>,
) -> Result<Json<SmallOffer>, Response> {
    let source = downloadable(&state, &viewer, id).await?;
    let light = made_at_once(&state, &source, &q).await?;
    let item = source.item;
    let tracks = kept_tracks(&item.audio_tracks, q.audio.as_deref())
        .len()
        .max(1) as u64;
    let now = light.as_ref().is_some_and(|video| !video.stands_still());
    let small = state.downloads.prepared.small();
    let offer = blocking(move || {
        Ok(source_of(&item).and_then(|source| match light {
            Some(Video::Shrunk(shrunk)) => Some(small.offer_shrunk(&source, &shrunk)),
            Some(Video::Light(light)) => small.offer_light(&source, &light, tracks),
            _ => small.offer(&source, tracks),
        }))
    })
    .await?;
    let offer = offer.map(|offer| SmallOffer {
        now,
        ..offer.into()
    });
    Ok(Json(offer.unwrap_or_default()))
}

/// `DELETE /api/items/:id/download/small` → the viewer no longer waits for the
/// title's smaller download. The server stops making it once nobody does, and a
/// light one once nobody takes it.
pub async fn give_up_small(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(id): Path<String>,
) -> Result<StatusCode, Response> {
    if let Ok(source) = downloadable(&state, &viewer, id.clone()).await {
        state
            .downloads
            .prepared
            .give_up_light(&PathBuf::from(source.input));
    }
    let user_id = viewer.user.id;
    query(&state.db, move |pool| {
        small_downloads::give_up(&pool, &id, &user_id)
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

// How the title is made smaller while the phone waits, in a codec it decodes, or
// `None` where the viewer or this server does not do that.
async fn made_at_once(
    state: &SharedState,
    source: &Downloadable,
    q: &DownloadQuery,
) -> Result<Option<Video>, Response> {
    let Some(source) = source_of(&source.item).filter(|_| source.is_light) else {
        return Ok(None);
    };
    let small = state.downloads.prepared.small();
    let decodes = q.video.clone().unwrap_or_default();
    let is_mixed = q.mixed == Some(true);
    blocking(move || {
        let is_decoded = |shrunk: &Shrunk| declares(&decodes, shrunk.codec().name());
        Ok(match small.shrunk(&source).filter(is_decoded) {
            Some(shrunk) if is_mixed => Some(Video::Shrunk(shrunk.mixed(&source))),
            Some(shrunk) => Some(Video::Shrunk(shrunk)),
            None => light_of(&source, &decodes).map(Video::Light),
        })
    })
    .await
}

fn light_of(source: &Source, decodes: &str) -> Option<Light> {
    let video = source.video.as_ref()?;
    Light::choose((video.width?, video.height?), |codec| declares(decodes, codec))
}

pub(super) async fn picture_of(
    state: &SharedState,
    source: &Downloadable,
    q: &DownloadQuery,
) -> Result<Video, Response> {
    if let Some(video) = made_at_once(state, source, q).await? {
        return Ok(video);
    }
    let small = state.downloads.prepared.small();
    let input = PathBuf::from(&source.input);
    let picture = blocking(move || Ok(small.picture(&input))).await?;
    picture.map(Video::Small).ok_or_else(not_made)
}

pub(super) async fn require_made(recipe: &Recipe) -> Result<(), Response> {
    let picture = match &recipe.video {
        Video::Small(picture) => picture,
        Video::Light(_) | Video::Shrunk(_) => return Err(not_begun()),
        Video::Copy { .. } | Video::Reencode(_) => return Ok(()),
    };
    let made = tokio::fs::try_exists(picture).await.unwrap_or(false);
    made.then_some(()).ok_or_else(not_made)
}

/// Where the smaller download `recipe` stands before its picture is made. `None`
/// once it is made, and for a download of any other size.
pub(super) async fn before_it_is_made(
    state: &SharedState,
    item: &MediaItem,
    recipe: &Recipe,
) -> Result<Option<PreparedDownload>, Response> {
    let prepared = &state.downloads.prepared;
    let is_small = matches!(recipe.video, Video::Small(_));
    if !is_small || prepared.ready(recipe.clone()).await.is_some() {
        return Ok(None);
    }
    let Some(source) = source_of(item) else {
        return Ok(Some(PreparedDownload::Refused));
    };
    let small = prepared.small();
    let standing = blocking(move || Ok(small.standing(&source))).await?;
    Ok(match standing {
        Standing::Made => None,
        Standing::Refused => Some(PreparedDownload::Refused),
        Standing::Unmade { progress } => Some(PreparedDownload::Waiting { progress }),
    })
}

/// The viewer joins those who wait for the title's smaller download.
pub(super) async fn join_the_wait(
    state: &SharedState,
    viewer: Viewer,
    item_id: String,
) -> Result<(), Response> {
    let state = state.clone();
    blocking(move || ask(&state, &item_id, &viewer.user.id)).await?;
    Ok(())
}

fn not_begun() -> Response {
    let detail =
        "the light download waits for its turn or for someone who watches, ask again later";
    json_error(StatusCode::SERVICE_UNAVAILABLE, detail)
}

fn not_made() -> Response {
    json_error(StatusCode::NOT_FOUND, "the smaller download is not made yet")
}
