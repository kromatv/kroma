use axum::extract::{Path, Query, State};
use axum::response::Response;
use axum::Json;
use kroma_media::offline::Readiness;
use serde::Serialize;

use super::audio_args::kept_indices;
use super::recipe::{downloadable, recipe_of};
use super::DownloadQuery;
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
}

/// A [`PreparedDownload`] with the audio tracks the download keeps by index,
/// absent when it keeps every one, so a client lists what the file holds.
#[derive(Debug, PartialEq, Serialize)]
pub struct PreparedAnswer {
    #[serde(flatten)]
    pub standing: PreparedDownload,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio: Option<Vec<u32>>,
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
pub async fn prepare_download(
    (State(state), AuthViewer(viewer)): (State<SharedState>, AuthViewer),
    Path(id): Path<String>,
    Query(q): Query<DownloadQuery>,
) -> Result<Json<PreparedAnswer>, Response> {
    let (item, input) = downloadable(&state, &viewer, id).await?;
    let audio = kept_indices(&item.audio_tracks, q.audio.as_deref());
    let recipe = recipe_of(&state, &item, input, &q).await;
    let budget = transcode_cache_limit_bytes(&state.settings);
    let readiness = state.downloads.prepared.prepare(recipe, budget).await;
    Ok(Json(PreparedAnswer {
        standing: readiness.into(),
        audio,
    }))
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
        ]
        .map(|answer| serde_json::to_value(answer).unwrap());

        assert_eq!(
            answers,
            [
                serde_json::json!({ "status": "preparing", "progress": 0.5, "follow": true }),
                serde_json::json!({ "status": "ready", "bytes": 42 }),
                serde_json::json!({ "status": "stream" }),
            ]
        );
    }

    #[test]
    fn an_answer_names_the_audio_it_keeps_only_when_it_drops_some() {
        let narrowed = PreparedAnswer {
            standing: PreparedDownload::Stream,
            audio: Some(vec![1]),
        };
        let whole = PreparedAnswer {
            standing: PreparedDownload::Ready { bytes: 42 },
            audio: None,
        };

        let answers = [narrowed, whole].map(|answer| serde_json::to_value(answer).unwrap());

        assert_eq!(
            answers,
            [
                serde_json::json!({ "status": "stream", "audio": [1] }),
                serde_json::json!({ "status": "ready", "bytes": 42 }),
            ]
        );
    }
}
