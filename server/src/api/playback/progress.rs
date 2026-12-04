//! Resume positions: one item's saved position, the whole list, and the
//! "Continue watching" rail built from it.

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use crate::api::util::query;
use crate::api::visibility::{self, AuthViewer, Title};
use crate::db::{self, ItemMarks};
use crate::i18n::ContentLocale;
use crate::services::progress::Reported;
use crate::services::settings;
use crate::state::SharedState;

#[derive(Debug, Deserialize)]
pub struct ProgressBody {
    #[serde(rename = "positionMs")]
    pub position_ms: i64,
    #[serde(rename = "durationMs")]
    pub duration_ms: Option<i64>,
}

/// `PUT /api/progress/:id` (Bearer) `{ positionMs, durationMs }` → 200
/// `{ watched }`. The server applies the watched rule here, once for every
/// client: past the credits marker or the played threshold the item is flagged
/// watched, and the position is kept. The answer waits on no write: the save is
/// written in the background, and reads of this item see it at once.
pub async fn save_progress(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(item_id): Path<String>,
    Json(body): Json<ProgressBody>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&item_id)).await {
        return resp;
    }
    let marks = match item_marks(&state, &item_id).await {
        Ok(marks) => marks,
        Err(resp) => return resp,
    };
    let reported = Reported {
        user_id: viewer.user.id,
        item_id,
        position_ms: body.position_ms.max(0),
        duration_ms: body.duration_ms,
    };
    let watched = state
        .progress
        .save(reported, marks, settings::played_percent(&state.settings));
    Json(json!({ "watched": watched })).into_response()
}

pub(super) async fn item_marks(state: &SharedState, item_id: &str) -> Result<ItemMarks, Response> {
    if let Some(marks) = state.progress.cached_marks(item_id) {
        return Ok(marks);
    }
    let id = item_id.to_owned();
    let marks = query(&state.db, move |pool| db::item_marks(&pool, &id)).await?;
    state.progress.remember_marks(item_id, marks);
    Ok(marks)
}

/// Runs `write` for one account and item once every save made before it is
/// written, answering 204.
pub(super) async fn overrule(
    state: &SharedState,
    (user_id, item_id): (String, String),
    write: fn(&db::Pool, &str, &str) -> anyhow::Result<()>,
) -> Response {
    let progress = state.progress.clone();
    match query(&state.db, move |pool| {
        progress.after_pending(|| write(&pool, &user_id, &item_id))
    })
    .await
    {
        Ok(()) => StatusCode::NO_CONTENT.into_response(),
        Err(resp) => resp,
    }
}

/// `DELETE /api/progress/:id` (Bearer) → 204 (finished / removed from Continue).
pub async fn delete_progress(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(item_id): Path<String>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&item_id)).await {
        return resp;
    }
    overrule(&state, (viewer.user.id, item_id), db::delete_progress).await
}

/// `GET /api/progress/:id` (Bearer) → `ProgressEntry | null` for one item, so the
/// player can resume without fetching the whole list. `resumable` says whether
/// it should: past the resume threshold and not yet watched. A save not yet
/// written reads as it will once it is.
pub async fn get_progress(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(item_id): Path<String>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&item_id)).await {
        return resp;
    }
    let thresholds = settings::watch_thresholds(&state.settings);
    let progress = state.progress.clone();
    match query(&state.db, move |_| {
        progress.read((&viewer.user.id, &item_id), thresholds)
    })
    .await
    {
        Ok(entry) => Json(entry).into_response(),
        Err(resp) => resp,
    }
}

/// `GET /api/progress` (Bearer) → `ProgressEntry[]` (all saved positions).
pub async fn list_progress(State(state): State<SharedState>, AuthViewer(viewer): AuthViewer) -> Response {
    let uid = viewer.user.id.clone();
    let thresholds = settings::watch_thresholds(&state.settings);
    let mut entries = match query(&state.db, move |pool| {
        db::list_progress(&pool, &uid, thresholds)
    })
    .await
    {
        Ok(p) => p,
        Err(resp) => return resp,
    };
    let ids = entries.iter().map(|e| e.item_id.clone()).collect();
    match visibility::visible_item_ids(&state, &viewer, ids).await {
        Ok(visible) => {
            entries.retain(|e| visible.contains(&e.item_id));
            Json(entries).into_response()
        }
        Err(resp) => resp,
    }
}

/// `GET /api/continue` (Bearer) → `ContinueItem[]` (resumable, newest first).
pub async fn continue_watching(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
) -> Response {
    let uid = viewer.user.id.clone();
    let thresholds = settings::watch_thresholds(&state.settings);
    match query(&state.db, move |pool| {
        let mut rows = db::continue_watching(&pool, &uid, thresholds)?;
        db::localize::overlay_each(&pool, rows.iter_mut().map(|r| &mut r.item), locale)?;
        Ok(rows)
    })
    .await
    {
        Ok(mut rows) => {
            match visibility::keep_items(&state, &viewer, &mut rows).await {
                Ok(()) => Json(rows).into_response(),
                Err(resp) => resp,
            }
        }
        Err(resp) => resp,
    }
}
