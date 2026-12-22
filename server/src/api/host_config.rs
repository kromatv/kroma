//! The `/_host/config` callback: a module reads the values of the settings its
//! manifest declares under `config`, its secrets included. The caller is named
//! by the token it presents, so a module reaches its own values and no other's.

use std::sync::Arc;

use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Extension, Json, Router};
use kroma_engine::modules::ModuleConfig;
use kroma_module_supervisor::Supervisor;

use crate::api::util::blocking;
use crate::state::SharedState;

/// The `/_host/config` route. Merge into the `/api` router before the
/// `Extension(supervisor)` layer, which this handler reads.
pub fn routes() -> Router<SharedState> {
    Router::new().route("/_host/config", get(own_config))
}

pub(super) fn caller(supervisor: &Supervisor, headers: &HeaderMap) -> Option<String> {
    let bearer = headers
        .get(axum::http::header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")?;
    supervisor.module_of_token(bearer)
}

async fn own_config(
    State(state): State<SharedState>,
    Extension(supervisor): Extension<Arc<Supervisor>>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    let Some(module) = caller(&supervisor, &headers) else {
        return Err((StatusCode::UNAUTHORIZED, "bad host token").into_response());
    };
    let values = blocking(move || {
        let declared = supervisor
            .installed_manifests()
            .into_iter()
            .find(|m| m.id == module)
            .map(|m| m.config)
            .unwrap_or_default();
        let config = ModuleConfig {
            id: &module,
            declared: &declared,
        };
        Ok(config.values(&state.settings))
    })
    .await?;
    Ok(Json(values).into_response())
}
