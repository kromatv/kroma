//! On-device subtitle generation endpoints: kick off a Whisper transcription or an
//! LLM translation, poll its live progress, cancel it, and list/serve/delete the
//! generated tracks. Generation is fire-and-poll: `generate` registers the work and
//! returns a `genId` immediately, then runs on a blocking thread reporting progress
//! into [`crate::services::subtitles::GenRegistry`]; the client polls `generations`.

use axum::body::Body;
use axum::extract::{DefaultBodyLimit, Path, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Serialize;

use crate::api::error::json_error;
use crate::api::extract::AuthUser;
use crate::api::media_ticket::MediaViewer;
use crate::api::permission::require;
use crate::api::util::query;
use crate::api::visibility::{self, AuthViewer, Title};
use crate::boot::transcriber::TranscriberClient;
use crate::db;
use crate::model::Permission;
use crate::services::settings;
use crate::state::SharedState;
use axum::routing::{delete, get, post};
use axum::Router;

mod generate;

const MAX_GENERATE_BYTES: usize = 4 * 1024;

use generate::{cancel_generation, generate, generations};

/// Authenticated subtitle generation/management endpoints (gated by the session
/// middleware).
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route(
            "/items/{id}/subtitles/generate",
            post(generate).layer(DefaultBodyLimit::max(MAX_GENERATE_BYTES)),
        )
        .route("/items/{id}/subtitles/capabilities", get(capabilities))
        .route("/items/{id}/subtitles/generations", get(generations))
        .route(
            "/items/{id}/subtitles/generations/{gen}",
            delete(cancel_generation),
        )
        .route("/items/{id}/subtitles/downloaded", get(list))
        .route(
            "/items/{id}/subtitles/downloaded/{dl}",
            delete(delete_downloaded),
        )
}

/// Outside the session middleware because the player fetches this URL itself and
/// cannot attach a bearer; gated instead by the media credential, like the other
/// byte routes (ACCT-35).
pub fn public_routes() -> Router<SharedState> {
    Router::new().route("/items/{id}/subtitles/dl/{dl}", get(file))
}

/// A generated/cached subtitle as the client sees it, with its WebVTT URL.
#[derive(Debug, Serialize)]
pub struct DownloadedSubView {
    pub id: String,
    pub language: Option<String>,
    pub label: String,
    pub provider: String,
    pub url: String,
}

fn to_view(item_id: &str, s: db::DownloadedSub) -> DownloadedSubView {
    DownloadedSubView {
        url: format!("/api/items/{item_id}/subtitles/dl/{}.vtt", s.id),
        id: s.id,
        language: s.language,
        label: s.label,
        provider: s.provider,
    }
}

/// Which generation actions this server build + config enable (so the player hides
/// empty buttons). `transcribe` needs the in-process Whisper feature; `translate`
/// needs a default LLM provider configured (the admin IA page).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SubCapabilities {
    pub transcribe: bool,
    pub translate: bool,
    pub delete: bool,
}

/// `GET /api/items/:id/subtitles/capabilities`. Server config, not item-specific,
/// but kept under the item path for client convenience; `delete` is the caller's.
pub async fn capabilities(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Path(_id): Path<String>,
) -> Response {
    Json(SubCapabilities {
        transcribe: transcriber_available(&state),
        translate: translator_available(&state),
        delete: user.can(Permission::LibraryManage),
    })
    .into_response()
}

// Transcription runs in whichever module answers the `transcriber` point, so it
// is available when that resolves, not on a compile-time core feature.
// `capabilities` and `generate` must answer from the same check or the player
// offers a button whose endpoint refuses it.
pub(super) fn transcriber_available(state: &SharedState) -> bool {
    kroma_module_host::service::<TranscriberClient>(state).is_some_and(|t| t.available())
}

pub(super) fn translator_available(state: &SharedState) -> bool {
    settings::llm_enabled(&state.settings) && settings::default_provider(&state.settings).is_some()
}

/// `GET /api/items/:id/subtitles/downloaded` → this item's generated subtitles.
pub async fn list(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(id): Path<String>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&id)).await {
        return resp;
    }
    let item = id.clone();
    match query(&state.db, move |pool| {
        let conn = pool.get()?;
        Ok(db::downloaded_subs_for_item(&conn, &item)?)
    })
    .await
    {
        Ok(subs) => Json(
            subs.into_iter()
                .map(|s| to_view(&id, s))
                .collect::<Vec<_>>(),
        )
        .into_response(),
        Err(resp) => resp,
    }
}

/// `DELETE /api/items/:id/subtitles/downloaded/:dl` → remove a generated track
/// (DB row + cached WebVTT file). Every viewer of the title shares the track, so
/// this takes `library.manage`.
pub async fn delete_downloaded(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path((id, dl)): Path<(String, String)>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&id)).await {
        return resp;
    }
    if let Err(resp) = require(&viewer.user, Permission::LibraryManage) {
        return resp;
    }
    remove_track(&state, id, dl.trim_end_matches(".vtt").to_string()).await
}

async fn remove_track(state: &SharedState, id: String, dl_id: String) -> Response {
    let pool = state.db.clone();
    let path =
        match tokio::task::spawn_blocking(move || db::delete_downloaded_sub(&pool, &id, &dl_id))
            .await
        {
            Ok(Ok(p)) => p,
            _ => {
                return json_error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "could not delete subtitle",
                )
            }
        };
    match path {
        Some(p) => {
            let _ = tokio::fs::remove_file(&p).await;
            StatusCode::NO_CONTENT.into_response()
        }
        None => json_error(StatusCode::NOT_FOUND, "subtitle not found"),
    }
}

/// `GET /api/items/:id/subtitles/dl/:dl.vtt` → serve a cached generated WebVTT.
pub async fn file(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path((id, dl)): Path<(String, String)>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&id)).await {
        return resp;
    }
    let dl_id = dl.trim_end_matches(".vtt").to_string();
    let sub = match query(&state.db, move |pool| {
        let conn = pool.get()?;
        Ok(db::downloaded_sub(&conn, &id, &dl_id)?)
    })
    .await
    {
        Ok(Some(s)) => s,
        Ok(None) => return json_error(StatusCode::NOT_FOUND, "subtitle not found"),
        Err(resp) => return resp,
    };
    match tokio::fs::read(&sub.path).await {
        Ok(bytes) => Response::builder()
            .header(header::CONTENT_TYPE, "text/vtt; charset=utf-8")
            .header(header::CACHE_CONTROL, "public, max-age=86400")
            .body(Body::from(bytes))
            .unwrap(),
        Err(_) => json_error(StatusCode::NOT_FOUND, "subtitle file missing"),
    }
}
