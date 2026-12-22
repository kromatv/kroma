//! `GET /api/admin/network/relay`: whether a KROMA+ relay leads visitors to this
//! server, at which address, and what is wrong when it does not.

use axum::extract::State;
use axum::response::Response;
use axum::Json;

use crate::api::extract::AuthUser;
use crate::model::Permission;
use crate::services::relay::RelayRoute;
use crate::state::SharedState;

pub(super) async fn show(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Json<RelayRoute>, Response> {
    super::super::require(&user, Permission::SettingsManage)?;
    Ok(Json(state.relay.route()))
}
