//! `GET /api/admin/network/relay`: whether a KROMA+ relay leads visitors to this
//! server, at which address, and what is wrong when it does not.

use axum::extract::State;
use axum::response::Response;
use axum::Json;
use serde::Serialize;

use crate::api::extract::AuthUser;
use crate::model::Permission;
use crate::services::relay::RelayRoute;
use crate::state::SharedState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Told {
    #[serde(flatten)]
    route: RelayRoute,
    /// Whether this server goes by a name its owner chose, which one from before
    /// this field does not.
    takes_names: bool,
}

pub(super) async fn show(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Json<Told>, Response> {
    super::super::require(&user, Permission::SettingsManage)?;
    Ok(Json(Told {
        route: state.relay.route(),
        takes_names: true,
    }))
}
