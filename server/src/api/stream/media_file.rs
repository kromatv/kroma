//! The file a title plays, or the refusal that says why there is none.

use axum::http::StatusCode;
use axum::response::Response;

use crate::api::error::json_error;
use crate::model::MediaItem;

fn missing(message: &str) -> Response {
    json_error(StatusCode::NOT_FOUND, message)
}

/// The file `item` was scanned from. A demo title has none.
pub(crate) fn file_of(item: &MediaItem) -> Result<&str, Response> {
    item.abs_path
        .as_deref()
        .ok_or_else(|| missing("no media file for item"))
}

// Offline mount / moved file: fail in one stat instead of spawning ffmpeg and
// polling ~20s for a playlist that will never appear.
pub(super) async fn mounted_file(item: &MediaItem) -> Result<&str, Response> {
    let file = file_of(item)?;
    match tokio::fs::try_exists(file).await {
        Ok(true) => Ok(file),
        _ => Err(missing("media file unavailable (mount offline?)")),
    }
}
