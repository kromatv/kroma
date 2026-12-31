use std::io::{self, SeekFrom};
use std::ops::Range;
use std::path::{Path, PathBuf};

use axum::body::Body;
use axum::http::HeaderMap;
use axum::response::Response;
use futures_util::{StreamExt, TryFutureExt, TryStreamExt, stream};
use kv1::LAYOUT;
use tokio::fs::File;
use tokio::io::{AsyncReadExt, AsyncSeekExt, Take};

use super::Lane;
use super::transfer::Transfer;
use crate::stream::{metered_body, stream_made, stream_tagged_file};
use crate::ByteMeter;

/// A download that can be sent from any of its bytes on.
pub struct Made {
    pub(super) tag: String,
    pub(super) kept: Kept,
}

#[derive(Clone)]
pub(super) enum Kept {
    /// In a file on the shelf.
    File(PathBuf),
    /// Nowhere: its bytes are made as they are sent.
    Nowhere(Box<Transfer>, u64),
}

impl Made {
    pub(super) fn here(transfer: Transfer, bytes: u64) -> Self {
        Self {
            tag: format!("{}-{LAYOUT}-{bytes:x}", transfer.key),
            kept: Kept::Nowhere(Box::new(transfer), bytes),
        }
    }

    /// The download, or the range of it `req_headers` ask for, metered into `meter`.
    pub async fn stream<M: ByteMeter>(&self, req_headers: &HeaderMap, meter: M) -> Response {
        match &self.kept {
            Kept::File(path) => stream_tagged_file((path, &self.tag), req_headers, meter).await,
            Kept::Nowhere(transfer, bytes) => {
                let film = (transfer.film.as_path(), self.tag.as_str(), *bytes);
                let body = |range| transfer.as_ref().clone().body(range, meter);
                stream_made(film, req_headers, body).await
            }
        }
    }

    /// What `lane` carries of the download, or the range of that `asked` names, metered
    /// into `meter`.
    pub async fn stream_lane<M: ByteMeter>(
        &self,
        lane: Lane,
        (asked, meter): (&HeaderMap, M),
    ) -> Response {
        let (film, bytes) = self.kept.measured().await;
        let kept = self.kept.clone();
        let body = |range| {
            let part = move |place| kept.part(place, meter.clone()).into_data_stream();
            Body::from_stream(stream::iter(lane.places(range)).flat_map(part))
        };
        let tag = lane.tag(&self.tag);
        stream_made((film, &tag, lane.share(bytes)), asked, body).await
    }
}

impl Kept {
    // The file it comes from, and how many bytes the download has.
    async fn measured(&self) -> (&Path, u64) {
        match self {
            Self::File(path) => {
                let metadata = tokio::fs::metadata(path).await;
                (path, metadata.map_or(0, |metadata| metadata.len()))
            }
            Self::Nowhere(transfer, bytes) => (&transfer.film, *bytes),
        }
    }

    fn part<M: ByteMeter>(&self, place: Range<u64>, meter: M) -> Body {
        match self {
            Self::File(path) => {
                let read = part_of(path.clone(), place)
                    .map_ok(move |part| metered_body(part, meter).into_data_stream().map_err(io::Error::other));
                Body::from_stream(stream::once(read).try_flatten())
            }
            Self::Nowhere(transfer, _) => transfer.as_ref().clone().body(place, meter),
        }
    }
}

async fn part_of(path: PathBuf, place: Range<u64>) -> io::Result<Take<File>> {
    let mut file = File::open(path).await?;
    file.seek(SeekFrom::Start(place.start)).await?;
    Ok(file.take(place.end - place.start))
}
