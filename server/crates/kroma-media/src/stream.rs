//! HTTP range streaming of original media files. The server never transcodes
//! it just serves bytes, honouring the `Range` header so clients can seek.

use std::io::{Cursor, SeekFrom};
use std::ops::Range;
use std::path::Path;
use std::pin::Pin;
use std::task::{Context, Poll};

use axum::body::Body;
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::Response;
use tokio::fs::File;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncSeek, AsyncSeekExt, ReadBuf};
use tokio_util::io::ReaderStream;

use crate::json_error::json_error;

use crate::ByteMeter;

mod held;
mod range;
mod validators;

pub(crate) use held::held_body;
use range::{first_byte, parse_range, RangeOutcome};
use validators::{honoured, Validators};

const CHUNK_BYTES: usize = 256 * 1024;

/// Meters every byte handed to the response body into a [`ByteMeter`]. Socket
/// backpressure drives `poll_read`, so it counts bytes delivered, not read ahead.
pub struct CountingReader<R, M> {
    inner: R,
    meter: M,
}

impl<R, M> CountingReader<R, M> {
    pub fn new(inner: R, meter: M) -> Self {
        Self { inner, meter }
    }
}

impl<R: AsyncRead + Unpin, M: ByteMeter> AsyncRead for CountingReader<R, M> {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<std::io::Result<()>> {
        let before = buf.filled().len();
        let poll = Pin::new(&mut self.inner).poll_read(cx, buf);
        self.meter.add((buf.filled().len() - before) as u64);
        poll
    }
}

/// A response body that meters into `meter` through a [`CountingReader`], so a
/// body the client abandons counts only what it took.
pub fn metered_body<R, M>(reader: R, meter: M) -> Body
where
    R: AsyncRead + Unpin + Send + 'static,
    M: ByteMeter,
{
    Body::from_stream(ReaderStream::with_capacity(
        CountingReader::new(reader, meter),
        CHUNK_BYTES,
    ))
}

/// Honours `Range: bytes=start-end`: `206 Partial Content` with a
/// `Content-Range` when satisfiable, else a full `200 OK`. Never buffers the
/// whole file. Pass [`crate::Unmetered`] to opt out of bandwidth metering.
/// Answers carry a strong `ETag` and a `Last-Modified` drawn from the file's
/// size and modification time, so a download can resume; a `Range` whose
/// `If-Range` names neither is answered with the whole file.
pub async fn stream_file<M: ByteMeter>(path: &Path, req_headers: &HeaderMap, meter: M) -> Response {
    stream_as((path, None), req_headers, meter).await
}

/// [`stream_file`] under the `ETag` `tag`, for a file that was already sent
/// under it before it was whole.
pub async fn stream_tagged_file<M: ByteMeter>(
    (path, tag): (&Path, &str),
    req_headers: &HeaderMap,
    meter: M,
) -> Response {
    stream_as((path, Some(tag)), req_headers, meter).await
}

/// [`stream_file`] for something made out of `film` that is in no file: `bytes`
/// long and known by `tag`, any range of which `body` makes.
pub(crate) async fn stream_made(
    (film, tag, bytes): (&Path, &str, u64),
    req_headers: &HeaderMap,
    body: impl FnOnce(Range<u64>) -> Body,
) -> Response {
    let Ok(metadata) = tokio::fs::metadata(film).await else {
        return json_error(StatusCode::NOT_FOUND, "media file not found on disk");
    };
    let validators = Validators::of(&metadata, Some(tag));
    let asked = honoured(req_headers, validators.as_ref());
    let resp = match parse_range(&asked, bytes) {
        RangeOutcome::Full => full_response(body(0..bytes), bytes, "video/mp4"),
        RangeOutcome::Partial { start, end } => {
            partial_response(body(start..end + 1), (start, end, bytes), "video/mp4")
        }
        RangeOutcome::Unsatisfiable => unsatisfiable(bytes),
    };
    stamped(resp, validators)
}

fn stamped(mut resp: Response, validators: Option<Validators>) -> Response {
    if let Some(validators) = validators.filter(|_| resp.status().is_success()) {
        validators.stamp(resp.headers_mut());
    }
    resp
}

/// Names what `headers` go with `tag`, and says it can be asked for in ranges.
pub fn stamp_resumable(headers: &mut HeaderMap, tag: &str) {
    let Some(tag) = validators::etag(tag) else { return };
    headers.insert(header::ETAG, tag);
    headers.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
}

/// Whether `req_headers` ask to go on with a transfer that was sent under `tag`.
pub fn resumes(req_headers: &HeaderMap, tag: &str) -> bool {
    let held = req_headers.get(header::IF_RANGE);
    req_headers.contains_key(header::RANGE) && held.is_some() && held == validators::etag(tag).as_ref()
}

/// The byte `req_headers` ask to go on from, for a transfer that was sent under `tag`.
pub(crate) fn goes_on_from(req_headers: &HeaderMap, tag: &str) -> Option<u64> {
    resumes(req_headers, tag).then(|| first_byte(req_headers))?
}

async fn opened(path: &Path) -> std::io::Result<(File, std::fs::Metadata)> {
    let file = File::open(path).await?;
    let metadata = file.metadata().await?;
    Ok((file, metadata))
}

async fn stream_as<M: ByteMeter>(
    (path, tag): (&Path, Option<&str>),
    req_headers: &HeaderMap,
    meter: M,
) -> Response {
    let Ok((file, metadata)) = opened(path).await else {
        return json_error(StatusCode::NOT_FOUND, "media file not found on disk");
    };
    let body = (file, metadata.len(), content_type_for(path));
    stream_validated((body, Validators::of(&metadata, tag)), req_headers, meter).await
}

/// [`stream_file`] for `bytes` made from the file at `path`, which gives them
/// its type and its validators.
pub async fn stream_made_from<M: ByteMeter>(
    (path, bytes): (&Path, Vec<u8>),
    req_headers: &HeaderMap,
    meter: M,
) -> Response {
    let validators = tokio::fs::metadata(path).await.ok();
    let validators = validators.and_then(|metadata| Validators::of(&metadata, None));
    let len = bytes.len() as u64;
    let body = (Cursor::new(bytes), len, content_type_for(path));
    stream_validated((body, validators), req_headers, meter).await
}

async fn stream_validated<R, M>(
    ((reader, len, content_type), validators): ((R, u64, &str), Option<Validators>),
    req_headers: &HeaderMap,
    meter: M,
) -> Response
where
    R: AsyncRead + AsyncSeek + Unpin + Send + 'static,
    M: ByteMeter,
{
    let asked = honoured(req_headers, validators.as_ref());
    let resp = stream_reader(reader, len, content_type, &asked, meter).await;
    stamped(resp, validators)
}

/// [`stream_file`] over any seekable reader of `len` bytes.
async fn stream_reader<R, M>(
    mut reader: R,
    len: u64,
    content_type: &str,
    req_headers: &HeaderMap,
    meter: M,
) -> Response
where
    R: AsyncRead + AsyncSeek + Unpin + Send + 'static,
    M: ByteMeter,
{
    match parse_range(req_headers, len) {
        RangeOutcome::Full => full_response(metered_body(reader, meter), len, content_type),
        RangeOutcome::Partial { start, end } => {
            if reader.seek(SeekFrom::Start(start)).await.is_err() {
                return json_error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "could not seek media file",
                );
            }
            let body = metered_body(reader.take(end - start + 1), meter);
            partial_response(body, (start, end, len), content_type)
        }
        RangeOutcome::Unsatisfiable => unsatisfiable(len),
    }
}

fn unsatisfiable(len: u64) -> Response {
    let mut resp = json_error(
        StatusCode::RANGE_NOT_SATISFIABLE,
        "requested range not satisfiable",
    );
    resp.headers_mut().insert(
        header::CONTENT_RANGE,
        HeaderValue::from_str(&format!("bytes */{}", len))
            .unwrap_or(HeaderValue::from_static("bytes */0")),
    );
    resp
}

fn full_response(body: Body, total_size: u64, content_type: &str) -> Response {
    let mut resp = Response::new(body);
    let headers = resp.headers_mut();
    set_common_headers(headers, content_type);
    headers.insert(header::CONTENT_LENGTH, HeaderValue::from(total_size));
    resp
}

// `[start, end]` inclusive, per RFC 7233.
fn partial_response(
    body: Body,
    (start, end, total_size): (u64, u64, u64),
    content_type: &str,
) -> Response {
    let length = end - start + 1;
    let mut resp = Response::new(body);
    *resp.status_mut() = StatusCode::PARTIAL_CONTENT;
    let headers = resp.headers_mut();
    set_common_headers(headers, content_type);
    headers.insert(header::CONTENT_LENGTH, HeaderValue::from(length));
    headers.insert(
        header::CONTENT_RANGE,
        HeaderValue::from_str(&format!("bytes {}-{}/{}", start, end, total_size))
            .unwrap_or(HeaderValue::from_static("bytes 0-0/0")),
    );
    resp
}

fn set_common_headers(headers: &mut HeaderMap, content_type: &str) {
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_str(content_type)
            .unwrap_or(HeaderValue::from_static("application/octet-stream")),
    );
    headers.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
}

const CONTENT_TYPES: [(&str, &str); 11] = [
    ("mp4", "video/mp4"),
    ("m4v", "video/mp4"),
    ("mkv", "video/x-matroska"),
    ("webm", "video/webm"),
    ("mov", "video/quicktime"),
    ("avi", "video/x-msvideo"),
    ("ts", "video/mp2t"),
    ("mp3", "audio/mpeg"),
    ("m4a", "audio/mp4"),
    ("ogg", "audio/ogg"),
    ("oga", "audio/ogg"),
];

fn content_type_for(path: &Path) -> &'static str {
    let extension = path.extension().unwrap_or_default();
    CONTENT_TYPES
        .iter()
        .find(|(known, _)| extension.eq_ignore_ascii_case(known))
        .map_or("application/octet-stream", |(_, content_type)| content_type)
}

#[cfg(test)]
mod testing;

#[cfg(test)]
mod tests;
