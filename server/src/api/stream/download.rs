//! The offline download: the whole title as one fragmented MP4, served from the
//! file it was made into ahead of time where there is one, so a transfer
//! resumes, and remuxed by a per-request ffmpeg where there is not.

use std::net::SocketAddr;

use axum::body::Body;
use axum::extract::{ConnectInfo, Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::Response;
use kroma_media::stream::{stream_file, CountingReader};
use serde::Deserialize;
use tokio_util::io::ReaderStream;

use crate::api::error::json_error;
use crate::api::visibility::AuthViewer;
use crate::state::SharedState;

mod audio_args;
mod prepare;
mod recipe;
mod small;
mod streamed;

use super::byte_sink;
pub use prepare::prepare_download;
use recipe::{downloadable, recipe_of};
pub use small::{give_up_small, small_offer};

/// `?copy=` and `?video=` name codecs the client decodes natively. Absent means
/// the default (`copy` → `aac,ac3,eac3`; `video` → stream-copy the source);
/// present but empty (`?copy=`) means none, so transcode every track.
/// `?audio=` names the audio tracks to keep by their `index`; absent, or naming
/// none the title has, keeps every one. `?size=small` asks for the smaller
/// download: an AV1 picture the server makes on its own time, whatever `video`
/// says, with every kept track in AAC.
#[derive(Debug, Deserialize)]
pub struct DownloadQuery {
    pub copy: Option<String>,
    pub video: Option<String>,
    pub audio: Option<String>,
    pub size: Option<Size>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Size {
    Small,
}

/// `GET /api/items/:id/download` (optional `?copy=aac,ac3`, `?video=hevc,h264`, `?audio=0,2`)
/// → the whole title as one fragmented MP4 that phones play locally. Once
/// [`prepare_download`] has made it, the file is served with a length, an
/// `ETag` and ranges, so an interrupted transfer resumes. While it is being
/// made, the file is sent as it is written; where nothing is making it, it is
/// remuxed as it streams. Both are chunked with no `Content-Length`; the remux
/// road is capped by `state.downloads.streamed`, and a full gate answers `503`.
/// A smaller download answers `404` until its picture is made.
pub async fn download_item(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(id): Path<String>,
    Query(q): Query<DownloadQuery>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    let source = downloadable(&state, &viewer, id).await?;
    let recipe = recipe_of(&state, &source, &q).await?;
    let item = source.item;
    let sink = byte_sink(&state, &headers, &addr);
    let prepared = &state.downloads.prepared;
    let mut response = if let Some(path) = prepared.ready(recipe.clone()).await {
        stream_file(&path, &headers, sink).await
    } else if let Some(follow) = prepared.follow(recipe.clone()).await {
        chunked(follow.into_body(sink))?
    } else {
        let remux = streamed::remux(&state, &item.id, recipe).await?;
        chunked(Body::from_stream(ReaderStream::new(CountingReader::new(remux, sink))))?
    };
    if response.status().is_success() {
        if let Ok(named) = HeaderValue::from_str(&content_disposition(&item.title)) {
            response
                .headers_mut()
                .insert(header::CONTENT_DISPOSITION, named);
        }
    }
    Ok(response)
}

fn chunked(body: Body) -> Result<Response, Response> {
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "video/mp4")
        .body(body)
        .map_err(|e| {
            json_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                &format!("response build failed: {e}"),
            )
        })
}

// HTTP header values are ISO-8859-1, so `filename` is transliterated to ASCII and
// the real title rides in the RFC 5987 `filename*` form.
fn content_disposition(title: &str) -> String {
    let ascii: String = title
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == ' ' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let ascii = ascii.trim();
    // A title with nothing transliterable becomes bare underscores; prefer generic.
    let ascii = if ascii.chars().any(|c| c.is_ascii_alphanumeric()) {
        ascii
    } else {
        "download"
    };
    let encoded: String = title
        .bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_' | b'~') {
                (b as char).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect();
    format!("attachment; filename=\"{ascii}.mp4\"; filename*=UTF-8''{encoded}.mp4")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn content_disposition_is_ascii_with_utf8_filename_star() {
        let cd = content_disposition("Amélie");
        assert!(cd.is_ascii(), "header value must be ASCII: {cd}");
        assert!(cd.contains("filename=\"Am_lie.mp4\""));
        assert!(cd.contains("filename*=UTF-8''Am%C3%A9lie.mp4"));
        assert!(content_disposition("???").contains("filename=\"download.mp4\""));
    }
}
