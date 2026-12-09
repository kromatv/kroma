use axum::extract::{Path, Query, State};
use axum::response::Response;
use axum::Json;
use kroma_media::offline::Readiness;
use serde::Serialize;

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
    Preparing { progress: Option<f64> },
    /// Made: the download serves this many bytes, with ranges.
    Ready { bytes: u64 },
    /// Not made ahead: the download streams as it is remuxed.
    Stream,
}

impl From<Readiness> for PreparedDownload {
    fn from(readiness: Readiness) -> Self {
        match readiness {
            Readiness::Preparing { progress } => Self::Preparing { progress },
            Readiness::Ready { bytes, .. } => Self::Ready { bytes },
            Readiness::StreamOnly => Self::Stream,
        }
    }
}

/// `POST /api/items/:id/download/prepare` (the download's own `?copy=` and
/// `?video=`) → where the file this download is made into stands, starting it
/// when nothing is making it. It is made once, one title at a time, behind
/// playback. Once `ready`, `GET /download` with the same query serves that file
/// with a length, an `ETag` and ranges, so a transfer resumes where it broke;
/// `stream` means it is not made ahead and the download streams as before.
pub async fn prepare_download(
    (State(state), AuthViewer(viewer)): (State<SharedState>, AuthViewer),
    Path(id): Path<String>,
    Query(q): Query<DownloadQuery>,
) -> Result<Json<PreparedDownload>, Response> {
    let (item, input) = downloadable(&state, &viewer, id).await?;
    let recipe = recipe_of(&item, input, &q).await;
    let budget = transcode_cache_limit_bytes(&state.settings);
    let readiness = state.downloads.prepared.prepare(recipe, budget).await;
    Ok(Json(readiness.into()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_standing_reads_as_the_status_a_client_switches_on() {
        let answers = [
            PreparedDownload::Preparing {
                progress: Some(0.5),
            },
            PreparedDownload::Ready { bytes: 42 },
            PreparedDownload::Stream,
        ]
        .map(|answer| serde_json::to_value(answer).unwrap());

        assert_eq!(
            answers,
            [
                serde_json::json!({ "status": "preparing", "progress": 0.5 }),
                serde_json::json!({ "status": "ready", "bytes": 42 }),
                serde_json::json!({ "status": "stream" }),
            ]
        );
    }
}
