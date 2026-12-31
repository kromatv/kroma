use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::Json;
use kroma_media::offline::Readiness;
use serde::Serialize;

use super::audio_args::kept_indices;
use super::recipe::{downloadable, recipe_of};
use super::{small, DownloadQuery};
use crate::api::visibility::AuthViewer;
use crate::services::settings::transcode_cache_limit_bytes;
use crate::state::SharedState;

/// Where the file a download is made into stands.
#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum PreparedDownload {
    /// Being made, or waiting its turn; `progress` runs from 0 to 1 once known.
    /// `follow` once the file has begun: the download can start now, chunked
    /// as for `stream`, and takes the file as it is written.
    Preparing { progress: Option<f64>, follow: bool },
    /// Made: the download serves this many bytes, with ranges.
    Ready { bytes: u64 },
    /// Not made ahead: the download streams as it is remuxed.
    Stream,
    /// A smaller download whose picture the server makes on its own time, while
    /// nobody watches; `progress` runs from 0 to 1 once any of it is made.
    Waiting { progress: Option<f64> },
    /// A smaller download this server cannot make.
    Refused,
}

/// A [`PreparedDownload`] with the audio tracks the download keeps by index,
/// absent when it keeps every one, so a client lists what the file holds.
#[derive(Debug, PartialEq, Serialize)]
pub struct PreparedAnswer {
    #[serde(flatten)]
    pub standing: PreparedDownload,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio: Option<Vec<u32>>,
    /// What the picture is in, for a light download, which decides it here.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub picture: Option<&'static str>,
    /// About how many bytes a light download weighs, told before it is made.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub weighs: Option<u64>,
}

impl PreparedAnswer {
    fn before_it_is_made(standing: PreparedDownload, audio: Option<Vec<u32>>) -> Self {
        Self {
            standing,
            audio,
            picture: None,
            weighs: None,
        }
    }
}

impl From<Readiness> for PreparedDownload {
    fn from(readiness: Readiness) -> Self {
        match readiness {
            Readiness::Preparing { progress, follow } => Self::Preparing { progress, follow },
            Readiness::Ready { bytes, .. } => Self::Ready { bytes },
            Readiness::StreamOnly => Self::Stream,
        }
    }
}

/// `POST /api/items/:id/download/prepare` (the download's own `?copy=`,
/// `?video=` and `?audio=`) → where the file this download is made into stands,
/// and which audio tracks it keeps, starting it
/// when nothing is making it. It is made once, one title at a time, behind
/// playback. Once `ready`, `GET /download` with the same query serves that file
/// with a length, an `ETag` and ranges, so a transfer resumes where it broke;
/// `preparing` with `follow` means it can be fetched already, as it is written;
/// `stream` means it is not made ahead and the download streams as before.
///
/// With `?size=small` the title joins the ones the server makes smaller while
/// nobody watches, and the answer is `waiting` until its picture is made, or
/// `refused` where this server cannot make it. Whoever asked is notified when it
/// is ready, and [`give_up_small`](super::give_up_small) takes the ask back.
/// For a viewer with light downloads on, the title is made light at once
/// instead, in a codec `?video=` names, where this process or the server's video
/// chip can do it. The chip stands still while anyone watches. The answer then goes
/// the way of any other download, `refused` in place of `stream`.
pub async fn prepare_download(
    (State(state), AuthViewer(viewer)): (State<SharedState>, AuthViewer),
    Path(id): Path<String>,
    Query(q): Query<DownloadQuery>,
) -> Result<Json<PreparedAnswer>, Response> {
    let source = downloadable(&state, &viewer, id).await?;
    let audio = kept_indices(&source.item.audio_tracks, q.audio.as_deref());
    let recipe = recipe_of(&state, &source, &q).await?;
    if let Some(standing) = small::before_it_is_made(&state, &source.item, &recipe).await? {
        if matches!(standing, PreparedDownload::Waiting { .. }) {
            small::join_the_wait(&state, viewer, source.item.id).await?;
        }
        return Ok(Json(PreparedAnswer::before_it_is_made(standing, audio)));
    }
    let budget = transcode_cache_limit_bytes(&state.settings);
    let picture = recipe.light_codec();
    let weighs = recipe.weight();
    let standing = match state.downloads.prepared.prepare(recipe, budget).await {
        Readiness::StreamOnly if picture.is_some() => PreparedDownload::Refused,
        readiness => readiness.into(),
    };
    Ok(Json(PreparedAnswer {
        standing,
        audio,
        picture,
        weighs,
    }))
}

/// `DELETE /api/items/:id/download/prepare` (the download's own `?copy=`,
/// `?video=`, `?audio=` and `?size=`) → the phone has the whole file, so the
/// one made for it goes. It is made again for the next phone that asks.
pub async fn discard_download(
    (State(state), AuthViewer(viewer)): (State<SharedState>, AuthViewer),
    Path(id): Path<String>,
    Query(q): Query<DownloadQuery>,
) -> Result<StatusCode, Response> {
    let source = downloadable(&state, &viewer, id).await?;
    let recipe = recipe_of(&state, &source, &q).await?;
    state.downloads.prepared.discard(recipe).await;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_standing_reads_as_the_status_a_client_switches_on() {
        let answers = [
            PreparedDownload::Preparing {
                progress: Some(0.5),
                follow: true,
            },
            PreparedDownload::Ready { bytes: 42 },
            PreparedDownload::Stream,
            PreparedDownload::Waiting {
                progress: Some(0.25),
            },
            PreparedDownload::Refused,
        ]
        .map(|answer| serde_json::to_value(answer).unwrap());

        assert_eq!(
            answers,
            [
                serde_json::json!({ "status": "preparing", "progress": 0.5, "follow": true }),
                serde_json::json!({ "status": "ready", "bytes": 42 }),
                serde_json::json!({ "status": "stream" }),
                serde_json::json!({ "status": "waiting", "progress": 0.25 }),
                serde_json::json!({ "status": "refused" }),
            ]
        );
    }

    #[test]
    fn an_answer_says_what_the_file_holds_only_where_the_server_decided_it() {
        let narrowed = PreparedAnswer {
            standing: PreparedDownload::Stream,
            audio: Some(vec![1]),
            picture: Some("hevc"),
            weighs: Some(1_500),
        };
        let whole = PreparedAnswer {
            standing: PreparedDownload::Ready { bytes: 42 },
            audio: None,
            picture: None,
            weighs: None,
        };

        let answers = [narrowed, whole].map(|answer| serde_json::to_value(answer).unwrap());

        assert_eq!(
            answers,
            [
                serde_json::json!({ "status": "stream", "audio": [1], "picture": "hevc", "weighs": 1500 }),
                serde_json::json!({ "status": "ready", "bytes": 42 }),
            ]
        );
    }
}
