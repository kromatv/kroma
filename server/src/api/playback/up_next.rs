//! What to play next: a show's up-next episode, and the episodes following one
//! inside its show.

use axum::extract::{Path, State};
use axum::Json;

use crate::api::util::{query, Answer};
use crate::api::visibility::{self, AuthViewer, Title};
use crate::db;
use crate::i18n::ContentLocale;
use crate::model::{MediaItem, UpNext};
use crate::services::settings;
use crate::state::SharedState;

const UP_NEXT_EPISODES: usize = 20;

/// `GET /api/shows/:id/up-next` (Bearer) → `UpNext | null`. The episode to play to
/// continue this show (resume in-progress, else next unwatched, else first).
pub async fn up_next(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(show_id): Path<String>,
    ContentLocale(locale): ContentLocale,
) -> Answer<Json<Option<UpNext>>> {
    visibility::gate(&state, &viewer, Title::Show(&show_id)).await?;
    let thresholds = settings::watch_thresholds(&state.settings);
    let found = query(&state.db, move |pool| {
        let mut found = db::up_next_episode(&pool, (&viewer.user.id, &show_id), thresholds)?;
        db::localize::overlay_each(&pool, found.as_mut().map(|(i, _)| i), locale)?;
        Ok(found)
    })
    .await?;
    Ok(Json(found.map(|(item, resume)| UpNext { item, resume })))
}

/// `GET /api/items/:id/next` (Bearer) → `MediaItem | null`. The next episode in
/// the show (sequence-based; drives player autoplay).
pub async fn next_episode(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(item_id): Path<String>,
    ContentLocale(locale): ContentLocale,
) -> Answer<Json<Option<MediaItem>>> {
    visibility::gate(&state, &viewer, Title::Item(&item_id)).await?;
    let item = query(&state.db, move |pool| {
        let mut item = db::next_episode(&pool, &item_id)?;
        db::localize::overlay_each(&pool, item.as_mut(), locale)?;
        Ok(item)
    });
    item.await.map(Json)
}

/// `GET /api/items/:id/following` (Bearer) → `[MediaItem]`. Up to
/// `UP_NEXT_EPISODES` episodes after `id` in its show (sequence order), for the
/// player's "up next" episode rail. Empty for a movie / the last episode.
pub async fn following_episodes(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(item_id): Path<String>,
    ContentLocale(locale): ContentLocale,
) -> Answer<Json<Vec<MediaItem>>> {
    visibility::gate(&state, &viewer, Title::Item(&item_id)).await?;
    let items = query(&state.db, move |pool| {
        let mut items = db::following_episodes(&pool, &item_id, UP_NEXT_EPISODES)?;
        db::localize::overlay_items(&pool, &mut items, locale)?;
        Ok(items)
    });
    items.await.map(Json)
}
