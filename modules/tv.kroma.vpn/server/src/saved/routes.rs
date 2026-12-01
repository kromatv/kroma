use std::path::PathBuf;

use kroma::axum::extract::{Path, State};
use kroma::axum::http::StatusCode;
use kroma::axum::response::{IntoResponse, Response};
use kroma::axum::routing::{delete, post, put};
use kroma::axum::{Json, Router};
use kroma::domain::Permission;
use kroma::host::{json_error, run_blocking, service, AuthUser, HostCtx};
use serde::Deserialize;
use serde_json::json;

use super::{RoutingError, ROUTER_SLOTS};
use crate::routes::bring_up;
use crate::Vpn;

/// `POST /vpn/saved` body: WireGuard configs to keep. With `use`, the first of
/// them becomes the tunnel's at once.
#[derive(Debug, Deserialize)]
pub struct SaveConfigsBody {
    pub configs: Vec<String>,
    #[serde(default, rename = "use")]
    pub use_first: bool,
}

/// `PUT /vpn/saved/{id}/network` body: whether this config runs a tunnel of
/// its own that a network rule can send calls through by name.
#[derive(Debug, Deserialize)]
pub struct RoutableBody {
    pub on: bool,
}

const MAX_CONFIGS: usize = 64;

pub fn routes<S>() -> Router<S>
where
    S: HostCtx + Clone + Send + Sync + 'static,
{
    Router::new()
        .route("/vpn/saved", post(save::<S>))
        .route("/vpn/saved/{id}/use", post(use_saved::<S>))
        .route("/vpn/saved/{id}", delete(remove::<S>))
        .route("/vpn/saved/{id}/network", put(set_network::<S>))
}

fn dir(host: &dyn HostCtx) -> PathBuf {
    host.data_dir().join("vpn")
}

fn failed() -> Response {
    json_error(
        StatusCode::INTERNAL_SERVER_ERROR,
        "the request did not finish",
    )
}

pub(crate) fn listed(host: &dyn HostCtx) -> Response {
    let saved = super::views(&dir(host), &host.setting_str("vpnWgConfig", ""));
    Json(json!({ "saved": saved })).into_response()
}

async fn switch_to<S: HostCtx + Clone + Send + Sync + 'static>(
    state: &S,
    config: String,
) -> Result<(), Response> {
    let held = dir(state);
    let keeps_mullvad = crate::mullvad::uses_key(&held, &config);
    if !keeps_mullvad {
        run_blocking(move || crate::mullvad::forget(&held))
            .await
            .map_err(|_| failed())?;
    }
    bring_up(state, config).await;
    Ok(())
}

async fn save<S: HostCtx + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
    Json(body): Json<SaveConfigsBody>,
) -> Result<Response, Response> {
    state.require(&user, Permission::SettingsManage)?;
    if body.configs.is_empty() || body.configs.len() > MAX_CONFIGS {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "between 1 and 64 configs",
        ));
    }
    if let Some(index) = body.configs.iter().position(|c| !super::is_wireguard(c)) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "code": "invalidConfig", "index": index })),
        )
            .into_response());
    }
    let ids = super::add(&dir(&state), &body.configs).map_err(|_| failed())?;
    if body.use_first {
        if let Some(first) = ids.first().and_then(|id| super::find(&dir(&state), id)) {
            switch_to(&state, first.config).await?;
        }
    }
    Ok(listed(&state))
}

async fn use_saved<S: HostCtx + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    state.require(&user, Permission::SettingsManage)?;
    let saved = super::find(&dir(&state), &id)
        .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "no such config"))?;
    switch_to(&state, saved.config).await?;
    Ok(listed(&state))
}

async fn remove<S: HostCtx + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    state.require(&user, Permission::SettingsManage)?;
    let held = dir(&state);
    let was_active = super::find(&held, &id)
        .is_some_and(|saved| saved.config.trim() == state.setting_str("vpnWgConfig", "").trim());
    super::remove(&held, &id).map_err(|_| failed())?;
    if was_active {
        bring_up(&state, String::new()).await;
    } else if let Some(vpn) = service::<Vpn>(&state) {
        vpn.apply_routed(&state).await;
    }
    Ok(listed(&state))
}

pub(crate) fn router_full() -> Response {
    (
        StatusCode::CONFLICT,
        Json(json!({ "code": "routerFull", "max": ROUTER_SLOTS })),
    )
        .into_response()
}

async fn set_network<S: HostCtx + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
    Json(body): Json<RoutableBody>,
) -> Result<Response, Response> {
    state.require(&user, Permission::SettingsManage)?;
    let held = dir(&state);
    let routed = run_blocking(move || super::set_routable(&held, &id, body.on))
        .await
        .map_err(|_| failed())?;
    match routed {
        Ok(()) => {}
        Err(RoutingError::Missing) => {
            return Err(json_error(StatusCode::NOT_FOUND, "no such config"));
        }
        Err(RoutingError::Full) => return Err(router_full()),
        Err(RoutingError::Io(error)) => {
            tracing::warn!(%error, "could not keep the configs in the router");
            return Err(failed());
        }
    }
    if let Some(vpn) = service::<Vpn>(&state) {
        vpn.apply_routed(&state).await;
    }
    Ok(listed(&state))
}

#[cfg(test)]
mod tests;
