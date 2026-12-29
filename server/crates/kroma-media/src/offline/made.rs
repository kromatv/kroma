use std::path::PathBuf;

use axum::http::HeaderMap;
use axum::response::Response;
use kv1::LAYOUT;

use super::transfer::Transfer;
use crate::stream::{stream_made, stream_tagged_file};
use crate::ByteMeter;

/// A download that can be sent from any of its bytes on.
pub struct Made {
    pub(super) tag: String,
    pub(super) kept: Kept,
}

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
}
