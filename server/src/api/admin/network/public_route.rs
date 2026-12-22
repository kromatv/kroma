//! `GET /api/admin/network/public-route`: whether signed-in apps are offered
//! this server's own public address, and where its certificate stands.

use axum::Json;
use axum::extract::State;
use axum::response::Response;

use crate::api::extract::AuthUser;
use crate::model::Permission;
use crate::services::direct::PublicRoute;
use crate::state::SharedState;

pub(super) async fn show(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Json<PublicRoute>, Response> {
    super::super::require(&user, Permission::SettingsManage)?;
    Ok(Json(state.direct.public_route()))
}
