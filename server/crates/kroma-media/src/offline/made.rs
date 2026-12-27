use std::path::PathBuf;

use axum::http::HeaderMap;
use axum::response::Response;

use crate::stream::stream_tagged_file;
use crate::ByteMeter;

/// A finished download on the shelf.
#[derive(Debug, PartialEq, Eq)]
pub struct Made {
    pub path: PathBuf,
    pub(super) tag: String,
}

impl Made {
    /// The file, or the range of it `req_headers` ask for, metered into `meter`.
    pub async fn stream<M: ByteMeter>(&self, req_headers: &HeaderMap, meter: M) -> Response {
        stream_tagged_file((&self.path, &self.tag), req_headers, meter).await
    }
}
