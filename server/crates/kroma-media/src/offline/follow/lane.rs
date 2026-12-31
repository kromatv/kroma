//! What one lane carries of a download that is still being made.

use std::io::{self, SeekFrom};

use axum::body::{Body, Bytes};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::Response;
use tokio::io::AsyncSeekExt;

use super::{Follow, NAP};
use crate::ByteMeter;
use crate::offline::Lane;
use crate::offline::light::Taker;
use crate::stream::{goes_on_from, stamp_resumable};

/// Past the end of any download. Nobody knows yet where this one ends, and an answer that
/// goes on from the middle has to name a last byte.
const NO_END: u64 = (1 << 40) - 1;

struct Carried {
    follow: Follow,
    lane: Lane,
    at: u64,
}

impl Follow {
    /// What `lane` carries of it, or the rest of that from the byte `asked` goes on from,
    /// metered into `meter`. It has no length, and ends with the download.
    pub fn stream_lane<M: ByteMeter>(mut self, lane: Lane, (asked, meter): (&HeaderMap, M)) -> Response {
        let tag = lane.tag(&self.tag());
        let from = goes_on_from(asked, &tag);
        let at = from.unwrap_or(0);
        self.taker.iter_mut().for_each(|taker| taker.is_on(lane, at));
        let mut response = Response::new(Carried { follow: self, lane, at }.into_body(meter));
        if let Some(range) = from.and_then(range_from) {
            *response.status_mut() = StatusCode::PARTIAL_CONTENT;
            response.headers_mut().insert(header::CONTENT_RANGE, range);
        }
        let headers = response.headers_mut();
        headers.insert(header::CONTENT_TYPE, HeaderValue::from_static("video/mp4"));
        stamp_resumable(headers, &tag);
        response
    }
}

fn range_from(from: u64) -> Option<HeaderValue> {
    HeaderValue::from_str(&format!("bytes {from}-{NO_END}/*")).ok()
}

impl Carried {
    fn into_body<M: ByteMeter>(self, meter: M) -> Body {
        Body::from_stream(futures_util::stream::try_unfold(self, move |mut carried| {
            let meter = meter.clone();
            async move {
                let chunk = carried.next().await?;
                Ok::<_, io::Error>(chunk.map(|chunk| {
                    meter.add(chunk.len() as u64);
                    (chunk, carried)
                }))
            }
        }))
    }

    async fn next(&mut self) -> io::Result<Option<Bytes>> {
        self.follow.taker.iter_mut().for_each(Taker::asks);
        let place = self.lane.place(self.at);
        let written = self.written_past(place.start).await?;
        let Some(end) = written.map(|written| written.min(place.end)) else {
            return Ok(None);
        };
        self.follow.file.seek(SeekFrom::Start(place.start)).await?;
        self.follow.sent = place.start;
        let chunk = self.follow.read_to(end).await?;
        self.at += chunk.len() as u64;
        Ok(Some(chunk))
    }

    // How far the file is written once that is past `at`, `None` where it ends before.
    async fn written_past(&mut self, at: u64) -> io::Result<Option<u64>> {
        loop {
            let written = self.follow.readable_end().await?;
            if written > at || self.follow.made {
                return Ok(Some(written).filter(|written| *written > at));
            }
            self.follow.taker.iter().for_each(Taker::waits);
            tokio::time::sleep(NAP).await;
        }
    }
}
