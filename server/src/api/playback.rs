//! Playback endpoints: the live-session heartbeats that feed the admin
//! dashboard. All require a session, and every one that names an item refuses an
//! item the caller's library grant does not cover (ACCT-21).

use axum::extract::DefaultBodyLimit;
use axum::http::StatusCode;
use axum::middleware::from_fn;
use axum::routing::{delete, get, post, put};
use axum::{Json, Router};

use crate::api::etag;
use crate::api::util::{query, Answer};
use crate::api::visibility::{self, AuthViewer};
use crate::db::Pool;
use crate::state::SharedState;

pub mod heartbeat;
mod not_interested;
pub mod progress;
mod reactions;
mod saved;
mod up_next;
mod viewing;
mod watch_state;

/// Playback progress / resume, watched markers, "Ma liste", what a person said
/// of a title (not for them, liked, loved), up-next and the live-session
/// heartbeats that feed the admin dashboard.
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/shows/{id}/up-next", get(up_next::up_next))
        .route("/items/{id}/next", get(up_next::next_episode))
        .route("/items/{id}/following", get(up_next::following_episodes))
        .merge(lists())
        .route(
            "/progress/{id}",
            get(progress::get_progress)
                .put(progress::save_progress)
                .delete(progress::delete_progress),
        )
        .merge(marks())
        .route(
            "/playback/ping",
            post(heartbeat::ping).layer(DefaultBodyLimit::max(heartbeat::MAX_BEAT_BYTES)),
        )
        .route(
            "/playback/stop",
            post(heartbeat::stop).layer(DefaultBodyLimit::max(heartbeat::MAX_BEAT_BYTES)),
        )
}

fn lists() -> Router<SharedState> {
    Router::new()
        .route("/progress", get(progress::list_progress))
        .route("/continue", get(progress::continue_watching))
        .route_layer(from_fn(etag::revalidate))
}

fn marks() -> Router<SharedState> {
    Router::new()
        .route("/watched", get(watch_state::list_watched))
        .route(
            "/watched/{id}",
            put(watch_state::mark_watched).delete(watch_state::unmark_watched),
        )
        .route("/my-list", get(watch_state::list_my_list))
        .route(
            "/my-list/{id}",
            put(watch_state::add_to_list).delete(watch_state::remove_from_list),
        )
        .route("/not-interested", get(not_interested::list))
        .route(
            "/not-interested/{id}",
            put(not_interested::mark).delete(not_interested::unmark),
        )
        .route("/reactions", get(reactions::list))
        .route("/reactions/{id}", delete(reactions::unreact))
        .route("/reactions/{id}/{reaction}", put(reactions::react))
}

async fn choose(
    state: &SharedState,
    (user_id, title_id): (String, String),
    write: impl FnOnce(&Pool, &str, &str) -> anyhow::Result<()> + Send + 'static,
) -> Answer<StatusCode> {
    let uid = user_id.clone();
    query(&state.db, move |pool| write(&pool, &uid, &title_id)).await?;
    state.home.moved(&user_id);
    Ok(StatusCode::NO_CONTENT)
}

async fn visible_ids(
    state: &SharedState,
    AuthViewer(viewer): AuthViewer,
    read: impl FnOnce(&Pool, &str) -> anyhow::Result<Vec<String>> + Send + 'static,
) -> Answer<Json<Vec<String>>> {
    let uid = viewer.user.id.clone();
    let mut ids = query(&state.db, move |pool| read(&pool, &uid)).await?;
    let visible = visibility::visible_saved_ids(state, &viewer, ids.clone()).await?;
    ids.retain(|id| visible.contains(id));
    Ok(Json(ids))
}
