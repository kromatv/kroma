//! The offline download: the whole title as one fragmented MP4, served from the
//! file it was made into ahead of time where there is one, so a transfer
//! resumes, and remuxed by a per-request ffmpeg where there is not.

use std::net::SocketAddr;

use axum::body::Body;
use axum::extract::{ConnectInfo, Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue};
use axum::response::{IntoResponse, Response};
use kroma_media::offline::{Follow, Recipe};
use kroma_media::stream::{resumes, stamp_resumable, CountingReader};
use serde::Deserialize;
use tokio_util::io::ReaderStream;

use crate::api::visibility::AuthViewer;
use crate::infra::metrics::ByteSink;
use crate::state::SharedState;

mod audio_args;
mod lane;
mod prepare;
mod recipe;
mod small;
mod streamed;
mod told;

use super::byte_sink;
pub use lane::download_lane;
pub use prepare::{discard_download, prepare_download};
use recipe::{downloadable, recipe_of};
pub use small::{give_up_small, small_offer};
use told::told;

/// `?copy=` and `?video=` name codecs the client decodes natively. Absent means
/// the default (`copy` → `aac,ac3,eac3`; `video` → stream-copy the source);
/// present but empty (`?copy=`) means none, so transcode every track.
/// `?audio=` names the audio tracks to keep by their `index`; absent, or naming
/// none the title has, keeps every one. `?size=small` asks for the smaller
/// download: an AV1 picture the server makes on its own time, whatever `video`
/// says, with every kept track in AAC, or a picture made light at once in a codec
/// `video` names, for a viewer who has light downloads on. `?mixed=true` says that
/// the client plays a light picture that goes from one of these codecs to another.
#[derive(Debug, Deserialize)]
pub struct DownloadQuery {
    pub copy: Option<String>,
    pub video: Option<String>,
    pub audio: Option<String>,
    pub size: Option<Size>,
    pub mixed: Option<bool>,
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
/// made, the file is sent as it is written under the same `ETag`, and a transfer
/// that broke then goes on once the file is made; where nothing is making it, it
/// is remuxed as it streams. Both are chunked with no `Content-Length`; the remux
/// road is capped by `state.downloads.streamed`, and a full gate answers `503`.
/// A smaller download answers `404` until its picture is made. A light one answers
/// `503` until its file has begun, and while it stands still for someone who
/// watches, so a phone asks again.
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
    let sink = byte_sink(&state, &headers, &addr);
    let item = source.item;
    let mut sent = sent(&state, (&item.id, recipe), (&headers, sink)).await?;
    if sent.status().is_success() {
        name(&mut sent, &item.title);
    }
    Ok(told(sent, &headers))
}

async fn sent(
    state: &SharedState,
    (item_id, recipe): (&str, Recipe),
    (headers, sink): (&HeaderMap, ByteSink),
) -> Result<Response, Response> {
    let prepared = &state.downloads.prepared;
    if let Some(follow) = prepared.follow(recipe.clone()).await {
        if !resumes(headers, &follow.tag()) {
            return Ok(followed(follow, sink));
        }
        follow.ended().await;
    }
    if let Some(made) = prepared.ready(recipe.clone()).await {
        return Ok(made.stream(headers, sink).await);
    }
    let remux = streamed::remux(state, item_id, recipe).await?;
    let counted = CountingReader::new(remux, sink);
    Ok(chunked(Body::from_stream(ReaderStream::new(counted))))
}

fn followed(follow: Follow, sink: ByteSink) -> Response {
    let tag = follow.tag();
    let mut response = chunked(follow.into_body(sink));
    stamp_resumable(response.headers_mut(), &tag);
    response
}

fn name(sent: &mut Response, title: &str) {
    let name = HeaderValue::from_str(&content_disposition(title)).ok();
    let headers = sent.headers_mut();
    headers.extend(name.map(|name| (header::CONTENT_DISPOSITION, name)));
}

fn chunked(body: Body) -> Response {
    ([(header::CONTENT_TYPE, "video/mp4")], body).into_response()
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
        assert!(content_disposition("Spider-Man 2").contains("filename=\"Spider-Man 2.mp4\""));
        assert!(content_disposition("???").contains("filename=\"download.mp4\""));
    }
}
