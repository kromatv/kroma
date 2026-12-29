//! How the admin arranged the home, read and replaced whole:
//!
//! - `GET /api/admin/home/rows` → `{ kinds, order, hidden }`.
//! - `PUT /api/admin/home/rows` with `{ order, hidden }` → what is now stored.
//!
//! `kinds` is every kind of row there is, in the order a home nobody arranged
//! is written in. An empty `order` leaves the rows in the order the server
//! learns from what is watched. Every user on every device sees the
//! arrangement.

use axum::extract::{DefaultBodyLimit, State};
use axum::routing::get;
use axum::{Json, Router};
use kroma_engine::modules::Arrangement;
use serde::Serialize;

use crate::api::permission::SettingsManager;
use crate::services::sections::{ArrangedHome, ROW_KINDS};
use crate::state::SharedState;

const MAX_BODY_BYTES: usize = 8 * 1024;

/// Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    let bounded = DefaultBodyLimit::max(MAX_BODY_BYTES);
    Router::new().route("/home/rows", get(read).put(replace).layer(bounded))
}

#[derive(Serialize)]
struct Rows {
    kinds: &'static [&'static str],
    #[serde(flatten)]
    arrangement: Arrangement,
}

async fn read(State(state): State<SharedState>, _: SettingsManager) -> Json<Rows> {
    stored(&state)
}

async fn replace(
    State(state): State<SharedState>,
    _: SettingsManager,
    Json(wanted): Json<Arrangement>,
) -> Json<Rows> {
    ArrangedHome::save(&state.settings, &state.db, &wanted);
    stored(&state)
}

fn stored(state: &SharedState) -> Json<Rows> {
    Json(Rows {
        kinds: &ROW_KINDS,
        arrangement: ArrangedHome::read(&state.settings).arrangement().clone(),
    })
}
