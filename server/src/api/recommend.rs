//! Read-only recommendation rows backed by content embeddings. "For You" is
//! Bearer-scoped to the caller because it reads their watch history; "similar"
//! and "themed" are public.

use axum::extract::{Path, Query, State};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::media::{items_in_view, ListView};
use crate::api::util::query;
use crate::api::visibility::{self, AuthViewer, Title};
use crate::db;
use crate::i18n::ContentLocale;
use crate::model::MediaItem;
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;
use kroma_engine::services::recommend;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/items/{id}/similar", get(similar))
        .route("/themed", get(themed))
        .route("/for-you", get(for_you))
}

const ROW_LEN: usize = 30;

/// `GET /api/for-you` — empty until the caller has watched something embeddable.
pub async fn for_you(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
) -> Response {
    let uid = viewer.user.id.clone();
    let engine = state.clone();
    match query(&state.db, move |pool| {
        let row = recommend::Row { viewer: &uid, len: ROW_LEN };
        let mut items = recommend::for_you(&engine, row)?;
        db::localize::overlay_items(&pool, &mut items, locale)?;
        Ok(items)
    })
    .await
    {
        Ok(mut items) => match visibility::keep_items(&state, &viewer, &mut items).await {
            Ok(()) => Json(items).into_response(),
            Err(resp) => resp,
        },
        Err(resp) => resp,
    }
}

#[derive(Deserialize)]
pub struct SimilarParams {
    view: Option<ListView>,
}

/// `GET /api/items/:id/similar` → `MediaItem[]`, or with `?view=card` →
/// `MediaCard[]`: the shape a poster rail draws.
pub async fn similar(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Path(id): Path<String>,
    Query(params): Query<SimilarParams>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&id)).await {
        return resp;
    }
    let uid = viewer.user.id.clone();
    let engine = state.clone();
    match query(&state.db, move |pool| {
        let row = recommend::Row { viewer: &uid, len: ROW_LEN };
        let mut items = recommend::similar(&engine, &id, row)?;
        db::localize::overlay_items(&pool, &mut items, locale)?;
        Ok(items)
    })
    .await
    {
        Ok(mut items) => match visibility::keep_items(&state, &viewer, &mut items).await {
            Ok(()) => items_in_view(items, params.view),
            Err(resp) => resp,
        },
        Err(resp) => resp,
    }
}

#[derive(Deserialize)]
pub struct ThemedParams {
    #[serde(default)]
    q: String,
}

/// `GET /api/themed?q=…` — a zero-shot themed row from the nearest titles to the
/// free-text phrase. An empty `q` yields an empty row, never "everything".
pub async fn themed(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Query(params): Query<ThemedParams>,
) -> Response {
    let q = params.q.trim().to_string();
    if q.is_empty() {
        return Json(Vec::<MediaItem>::new()).into_response();
    }
    // Embed and search together on the blocking pool: embedding is CPU work.
    let engine = state.clone();
    match query(&state.db, move |pool| {
        let mut items = recommend::themed(&engine, &pool, &q, ROW_LEN)?;
        db::localize::overlay_items(&pool, &mut items, locale)?;
        Ok(items)
    })
    .await
    {
        Ok(mut items) => match visibility::keep_items(&state, &viewer, &mut items).await {
            Ok(()) => Json(items).into_response(),
            Err(resp) => resp,
        },
        Err(resp) => resp,
    }
}
