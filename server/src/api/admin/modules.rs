//! Module management for the admin console. State persists in the settings store
//! under the `moduleStates` blob (see `kroma_engine::modules`).

use std::sync::Arc;

use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Extension, Json, Router};
use kroma_module_supervisor::Supervisor;
use serde::{Deserialize, Serialize};
use serde_json::json;

use super::module_call::ModuleCall;
use super::module_work::{attempt, bad};
use crate::api::permission::SettingsManager;
use crate::state::SharedState;

/// Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/modules", get(list_modules))
        .route("/modules/{id}/enabled", post(set_enabled))
        .route("/modules/{id}/restart", post(restart_module))
        .route("/modules/{id}/reinstall", post(reinstall_module))
        .route("/modules/{id}/held", post(set_held))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AdminModule {
    #[serde(flatten)]
    manifest: kroma_module_manifest::ModuleManifest,
    enabled: bool,
    removable: bool,
    /// Where this module came from, and whether a local build has replaced its
    /// component since.
    origin: kroma_module_supervisor::Origin,
    /// A module the supervisor is running right now.
    running: bool,
    /// This module ships code to run at all, a native build that will not start
    /// included. `false` for a library module, whose code is co-linked into
    /// another module: it is never "running", and reporting it as stopped would
    /// be a false alarm.
    has_sidecar: bool,
    /// Points this module `consumes` that no ENABLED module answers, as `point` or
    /// `point#id`. A module with entries here is installed, running and inert,
    /// which is otherwise silent: it answers nothing useful and nothing says why.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    unmet: Vec<String>,
}

async fn list_modules(
    State(state): State<SharedState>,
    Extension(supervisor): Extension<Arc<Supervisor>>,
    _: SettingsManager,
) -> Result<Response, Response> {
    let all = kroma_module_supervisor::installed::manifests(&state);
    let answered = crate::api::modules::answered_by(&all, &state);
    let mods: Vec<AdminModule> = all
        .into_iter()
        .map(|m| {
            let enabled = kroma_engine::modules::module_enabled(&state.settings, &m.id);
            let unmet = crate::api::modules::unmet_of(&m, &answered);
            let shipped = supervisor.shipped(&m.id);
            let running = supervisor.is_running(&m.id);
            AdminModule {
                manifest: m,
                enabled,
                removable: true,
                origin: shipped.origin.clone(),
                running,
                has_sidecar: shipped.component || shipped.native_build,
                unmet,
            }
        })
        .collect();
    Ok(Json(mods).into_response())
}

#[derive(Deserialize)]
struct EnabledBody {
    enabled: bool,
}

async fn set_enabled(
    State(state): State<SharedState>,
    ModuleCall { id, held: sup, .. }: ModuleCall,
    Json(body): Json<EnabledBody>,
) -> Result<Response, Response> {
    kroma_engine::modules::set_module_enabled(&state.settings, &state.db, &id, body.enabled);
    // The module comes up or goes down now, not at the next server restart. A
    // failed start is reported but does not undo the flag: the admin asked for
    // "enabled".
    let module_id = id.clone();
    let changed = tokio::task::spawn_blocking(move || {
        if !body.enabled {
            sup.stop(&module_id);
        } else if sup.installed_ids().contains(&module_id) {
            sup.start_installed(&module_id)?;
        }
        anyhow::Ok(())
    })
    .await;
    let changed = changed.unwrap_or_else(|stopped| Err(stopped.into()));
    let warning = changed.err().map(|e| format!("{e:#}"));
    state
        .events
        .publish_value(json!({ "type": "module.changed", "id": id, "enabled": body.enabled }));
    Ok(Json(json!({ "id": id, "enabled": body.enabled, "warning": warning })).into_response())
}

#[derive(Deserialize)]
struct HeldBody {
    held: bool,
}

/// `POST /admin/modules/{id}/held`: keep the module at the version it is at, or
/// let updates replace it again.
async fn set_held(
    ModuleCall {
        id,
        held: supervisor,
        ..
    }: ModuleCall,
    Json(body): Json<HeldBody>,
) -> Result<Response, Response> {
    if !supervisor.installed_ids().contains(&id) {
        return Err((StatusCode::NOT_FOUND, "module is not installed").into_response());
    }
    let answer = json!({ "id": id, "held": body.held });
    attempt("keeping the version", move || {
        Ok(supervisor.hold(&id, body.held)?)
    })
    .await?;
    Ok(Json(answer).into_response())
}

/// `POST /admin/modules/{id}/restart`: stop the module and start it again from
/// what is currently on disk. This is how a locally rebuilt component is picked
/// up without touching the enable toggle.
async fn restart_module(
    State(state): State<SharedState>,
    ModuleCall {
        id,
        held: supervisor,
        ..
    }: ModuleCall,
) -> Result<Response, Response> {
    refuse_when_off(&state, &id)?;
    let running = attempt("restart", move || {
        supervisor.stop(&id);
        supervisor.start_installed(&id)?;
        Ok(supervisor.is_running(&id))
    })
    .await?;
    Ok(Json(json!({ "restarted": true, "running": running })).into_response())
}

// Restarting or unpacking a module starts it, also one the operator has switched off.
fn refuse_when_off(state: &SharedState, id: &str) -> Result<(), Response> {
    if kroma_engine::modules::module_enabled(&state.settings, id) {
        return Ok(());
    }
    Err(bad("module is disabled"))
}

/// `POST /admin/modules/{id}/reinstall`: fetch the module again from the source
/// it was installed from and unpack it over the current copy.
///
/// Only possible when that source is refetchable: a module installed by
/// uploading a `.kmod` has no URL to go back to, and says so rather than
/// pretending. Use restart when the component is already the one you want.
async fn reinstall_module(
    State(state): State<SharedState>,
    ModuleCall {
        id,
        held: supervisor,
        ..
    }: ModuleCall,
) -> Result<Response, Response> {
    refuse_when_off(&state, &id)?;
    if supervisor.origin(&id).url.is_none() {
        return Err(bad("this module has no recorded source to reinstall from"));
    }
    let installed = kroma_module_store::install::reinstall(&state, &supervisor, &id)
        .await
        .map_err(|e| bad(&format!("reinstall failed: {e:#}")))?;
    let running = supervisor.is_running(&id);
    let answer = json!({ "reinstalled": true, "running": running, "module": installed });
    Ok(Json(answer).into_response())
}
