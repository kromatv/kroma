//! Resume positions: one item's saved position, the whole list, and the
//! "Continue watching" rail built from it.

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::IntoResponse;
use axum::Json;
use serde::{Deserialize, Deserializer};
use serde_json::{Value, json};

use crate::api::sent::held;
use crate::api::util::{Answer, query};
use crate::api::visibility::{self, AuthViewer, Title};
use crate::db::{self, ItemMarks};
use crate::i18n::ContentLocale;
use crate::model::ProgressEntry;
use crate::services::pages::{self, Watching};
use crate::services::progress::Reported;
use crate::services::settings;
use crate::state::SharedState;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressBody {
    pub position_ms: i64,
    #[serde(default, deserialize_with = "whole_ms")]
    pub duration_ms: Option<i64>,
}

fn whole_ms<'de, D: Deserializer<'de>>(body: D) -> Result<Option<i64>, D::Error> {
    let ms = Option::<f64>::deserialize(body)?;
    Ok(ms.map(|ms| ms.round() as i64))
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
) -> Answer<Json<Value>> {
    visibility::gate(&state, &viewer, Title::Item(&item_id)).await?;
    let reported = Reported {
        user_id: viewer.user.id,
        item_id,
        position_ms: body.position_ms.max(0),
        duration_ms: body.duration_ms,
    };
    let watched = keep(&state, reported).await?;
    Ok(Json(json!({ "watched": watched })))
}

/// Saves the position `reported`, and says whether it finishes its title.
pub async fn keep(state: &SharedState, reported: Reported) -> Answer<bool> {
    let marks = item_marks(state, &reported.item_id).await?;
    let played_percent = settings::played_percent(&state.settings);
    Ok(state.progress.save(reported, marks, played_percent))
}

pub async fn item_marks(state: &SharedState, item_id: &str) -> Answer<ItemMarks> {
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
) -> Answer<StatusCode> {
    let progress = state.progress.clone();
    query(&state.db, move |pool| {
        progress.after_pending(|| write(&pool, &user_id, &item_id))
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/progress/:id` (Bearer) → 204 (finished / removed from Continue).
pub async fn delete_progress(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(item_id): Path<String>,
) -> Answer<StatusCode> {
    visibility::gate(&state, &viewer, Title::Item(&item_id)).await?;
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
) -> Answer<Json<Option<ProgressEntry>>> {
    visibility::gate(&state, &viewer, Title::Item(&item_id)).await?;
    let thresholds = settings::watch_thresholds(&state.settings);
    let progress = state.progress.clone();
    let entry = query(&state.db, move |_| {
        progress.read((&viewer.user.id, &item_id), thresholds)
    });
    entry.await.map(Json)
}

/// `GET /api/progress` (Bearer) → `ProgressEntry[]` (all saved positions).
pub async fn list_progress(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
) -> Answer {
    let whose = Watching::of(&state, &viewer);
    if viewer.keeps_nothing() {
        return held(state, move |state| state.listings.pages.positions(&state.db, &whose)).await;
    }
    let mut entries = query(&state.db, move |pool| pages::positions(&pool, &whose)).await?;
    let ids = entries.iter().map(|e| e.item_id.clone()).collect();
    let visible = visibility::visible_item_ids(&state, &viewer, ids).await?;
    entries.retain(|e| visible.contains(&e.item_id));
    Ok(Json(entries).into_response())
}

/// `GET /api/continue` (Bearer) → `ContinueItem[]` (resumable, newest first).
pub async fn continue_watching(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
) -> Answer {
    let page = Watching::of(&state, &viewer).read_in(locale);
    if viewer.takes_shared_lists() {
        return held(state, move |state| state.listings.pages.continuing(&state.db, &page)).await;
    }
    let mut rows = query(&state.db, move |pool| pages::continuing(&pool, &page)).await?;
    visibility::keep_items(&state, &viewer, &mut rows).await?;
    Ok(Json(rows).into_response())
}
