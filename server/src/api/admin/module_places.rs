//! How the admin arranged what modules add to each place in the app, read and
//! replaced whole:
//!
//! - `GET /api/admin/modules/places` → `{ places: { <place>: { order, hidden } } }`.
//! - `PUT /api/admin/modules/places` with the same body → what is now stored.
//!
//! A place is a slot's name, or `home-row` for the rows modules add to the home
//! page. Every user on every device sees the arrangement.

use axum::extract::{DefaultBodyLimit, State};
use axum::response::Response;
use axum::routing::get;
use axum::{Json, Router};
use kroma_engine::modules::{arrangements, set_arrangements, Arrangements};
use serde::{Deserialize, Serialize};

use crate::api::extract::AuthUser;
use crate::model::Permission;
use crate::state::SharedState;

const MAX_BODY_BYTES: usize = 32 * 1024;

/// Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    Router::new().route(
        "/modules/places",
        get(read)
            .put(replace)
            .layer(DefaultBodyLimit::max(MAX_BODY_BYTES)),
    )
}

#[derive(Serialize, Deserialize)]
struct Places {
    places: Arrangements,
}

async fn read(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Json<Places>, Response> {
    super::require(&user, Permission::SettingsManage)?;
    Ok(Json(Places {
        places: arrangements(&state.settings),
    }))
}

async fn replace(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Json(body): Json<Places>,
) -> Result<Json<Places>, Response> {
    super::require(&user, Permission::SettingsManage)?;
    set_arrangements(&state.settings, &state.db, &body.places);
    Ok(Json(Places {
        places: arrangements(&state.settings),
    }))
}
