//! `GET /api/admin/network/public-route`: whether signed-in apps are offered
//! this server's own public address, and where its certificate stands.

use axum::Json;
use axum::extract::State;
use axum::response::Response;

use crate::api::permission::SettingsManager;
use crate::services::direct::PublicRoute;
use crate::state::SharedState;

pub(super) async fn show(
    State(state): State<SharedState>,
    _: SettingsManager,
) -> Result<Json<PublicRoute>, Response> {
    Ok(Json(state.direct.public_route()))
}
