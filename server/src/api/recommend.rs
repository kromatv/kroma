//! Read-only recommendation rows backed by content embeddings. "For You" is
//! Bearer-scoped to the caller because it reads their watch history; "similar"
//! and "themed" are public.

use axum::extract::{Path, Query, State};
use axum::response::IntoResponse;
use axum::Json;
use serde::Deserialize;

use crate::api::etag;
use crate::api::media::ListView;
use crate::api::util::{Answer, query};
use crate::api::visibility::{self, AuthViewer, Title, Viewer};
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
        .route_layer(axum::middleware::from_fn(etag::revalidate))
}

const ROW_LEN: usize = 30;

struct Asked {
    viewer: Viewer,
    locale: &'static str,
}

async fn row(
    state: &SharedState,
    asked: Asked,
    pick: impl FnOnce(&db::Pool) -> anyhow::Result<Vec<MediaItem>> + Send + 'static,
) -> Answer {
    let mut items = query(&state.db, move |pool| {
        let mut items = pick(&pool)?;
        db::localize::overlay_items(&pool, &mut items, asked.locale)?;
        Ok(items)
    })
    .await?;
    visibility::keep_items(state, &asked.viewer, &mut items).await?;
    Ok(Json(items).into_response())
}

async fn cards(
    state: &SharedState,
    asked: Asked,
    pick: impl FnOnce(&SharedState) -> anyhow::Result<Vec<String>> + Send + 'static,
) -> Answer {
    let engine = state.clone();
    let cards = query(&state.db, move |pool| {
        let ids = pick(&engine)?;
        let listed = engine.listings.picked_cards(&pool, asked.locale, &ids)?;
        Ok(visibility::kept_cards(&asked.viewer, listed.iter()))
    })
    .await?;
    Ok(Json(cards).into_response())
}

/// `GET /api/for-you`: films alone, ranked as the home of the caller ranks them.
pub async fn for_you(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
) -> Answer {
    let engine = state.clone();
    let uid = viewer.user.id.clone();
    let asked = Asked { viewer, locale };
    row(&state, asked, move |_| recommend::for_you(&engine, &uid)).await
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
) -> Answer {
    visibility::gate(&state, &viewer, Title::Item(&id)).await?;
    let engine = state.clone();
    let uid = viewer.user.id.clone();
    let asked = Asked { viewer, locale };
    if matches!(params.view, Some(ListView::Card)) {
        return cards(&state, asked, move |engine| {
            recommend::similar_ids(engine, &id, recommend::Row { viewer: &uid, len: ROW_LEN })
        })
        .await;
    }
    row(&state, asked, move |_| {
        recommend::similar(&engine, &id, recommend::Row { viewer: &uid, len: ROW_LEN })
    })
    .await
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
) -> Answer {
    let q = params.q.trim().to_string();
    if q.is_empty() {
        return Ok(Json(Vec::<MediaItem>::new()).into_response());
    }
    let engine = state.clone();
    let asked = Asked { viewer, locale };
    // Embed and search together on the blocking pool: embedding is CPU work.
    row(&state, asked, move |pool| recommend::themed(&engine, pool, &q, ROW_LEN)).await
}
