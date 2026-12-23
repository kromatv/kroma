//! Installed-module frontend assets: serves an installed module's Module
//! Federation remote (`remoteEntry.js` + chunks) and its one-script native
//! build (`native.js`) from `<data>/installed/:id/fe/*`,
//! public like the icon route. Under `/modules/<id>@<revision>/*`, the revision
//! the module list names, every file is immutable; the bare `/modules/<id>/*`
//! revalidates.

use std::path::{Component, PathBuf};

use axum::extract::{Path, Request, State};
use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use tower::ServiceExt;
use tower_http::services::ServeFile;

use crate::state::SharedState;

/// Public FE-asset serving, mounted at the app root (before the SPA fallback).
pub fn asset_routes() -> Router<SharedState> {
    Router::new().route("/modules/{id}/{*path}", get(serve_fe))
}

const IMMUTABLE: &str = "public, max-age=31536000, immutable";

async fn serve_fe(
    State(state): State<SharedState>,
    Path((module, path)): Path<(String, String)>,
    req: Request,
) -> Response {
    let (id, pinned) = match module.split_once('@') {
        Some((id, revision)) => (id, Some(revision)),
        None => (module.as_str(), None),
    };
    // Rebuild both id and path from Normal components so neither can escape the
    // module's fe dir.
    let Some(id) = safe_segment(id) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let rel: PathBuf = PathBuf::from(&path)
        .components()
        .filter_map(|c| match c {
            Component::Normal(p) => Some(p),
            _ => None,
        })
        .collect();
    if rel.as_os_str().is_empty() {
        return StatusCode::NOT_FOUND.into_response();
    }
    let file = state
        .config
        .data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR)
        .join(id)
        .join("fe")
        .join(&rel);
    if !tokio::fs::metadata(&file).await.is_ok_and(|m| m.is_file()) {
        return StatusCode::NOT_FOUND.into_response();
    }
    let Ok(res) = ServeFile::new(&file).oneshot(req).await;
    let mut res = res.into_response();
    res.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static(content_type_for(&rel)),
    );
    if pinned.is_some_and(|revision| is_current(&state, id, revision)) {
        res.headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static(IMMUTABLE));
    }
    res
}

fn is_current(state: &SharedState, id: &str, revision: &str) -> bool {
    kroma_module_supervisor::installed::frontend(state, id).is_some_and(|f| f.revision == revision)
}

// A plain path segment: rejects `.`, `..`, and separators to block traversal.
fn safe_segment(s: &str) -> Option<&str> {
    if s.is_empty() || s == "." || s == ".." || s.contains(['/', '\\']) {
        None
    } else {
        Some(s)
    }
}

fn content_type_for(path: &std::path::Path) -> &'static str {
    match path.extension().and_then(std::ffi::OsStr::to_str) {
        Some("js" | "mjs") => "text/javascript; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("json") => "application/json",
        Some("wasm") => "application/wasm",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("map") => "application/json",
        Some("html") => "text/html; charset=utf-8",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;

    #[test]
    fn every_file_a_frontend_ships_is_served_as_what_it_is() {
        let served = [
            ("remoteEntry.js", "text/javascript; charset=utf-8"),
            ("chunk.mjs", "text/javascript; charset=utf-8"),
            ("page.css", "text/css; charset=utf-8"),
            ("stats.json", "application/json"),
            ("chunk.js.map", "application/json"),
            ("codec.wasm", "application/wasm"),
            ("logo.svg", "image/svg+xml"),
            ("cover.png", "image/png"),
            ("frame.html", "text/html; charset=utf-8"),
            ("LICENSE", "application/octet-stream"),
        ];

        for (file, kind) in served {
            assert_eq!(content_type_for(Path::new(file)), kind, "{file}");
        }
    }

    #[test]
    fn a_module_id_can_name_no_folder_but_its_own() {
        let refused = ["", ".", "..", "a/b", "a\\b"].map(safe_segment);

        assert_eq!(refused, [None; 5]);
        assert_eq!(safe_segment("tv.kroma.notes"), Some("tv.kroma.notes"));
    }
}
