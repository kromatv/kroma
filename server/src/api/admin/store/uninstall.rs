use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use kroma_module_store::events;
use kroma_module_store::uninstall::{enabled_dependents, remove_module};
use serde_json::json;

use super::bad;
use crate::api::admin::module_call::ModuleCall;
use crate::state::SharedState;

#[derive(serde::Deserialize, Default)]
pub(super) struct UninstallQuery {
    // Skips the dependents guard; the UI asks for explicit confirmation first.
    #[serde(default)]
    force: bool,
}

pub(super) async fn uninstall(
    State(state): State<SharedState>,
    ModuleCall { id, held: sup, .. }: ModuleCall,
    Query(q): Query<UninstallQuery>,
) -> Result<Response, Response> {
    if !q.force {
        refuse_when_depended_on(&state, &id)?;
    }
    let op = events::Op::begin(&state, "uninstall", &id, json!([{ "id": id }]));
    let result = {
        let (id, state) = (id.clone(), state.clone());
        tokio::task::spawn_blocking(move || remove_module(&sup, &state, &id))
            .await
            .map_err(|_| bad("uninstall task panicked"))?
    };
    match result {
        Ok(()) => {
            op.finish(None);
            Ok(Json(json!({ "ok": true })).into_response())
        }
        Err(e) => {
            let msg = format!("uninstall failed: {e:#}");
            op.finish(Some(&msg));
            Err(bad(&msg))
        }
    }
}

// Dependents guard: removing a module other enabled modules hard-depend on
// would break them at their next port call. Surface who needs it
// (structured, so the UI can offer an informed force) instead of removing.
fn refuse_when_depended_on(state: &SharedState, id: &str) -> Result<(), Response> {
    let dependents = enabled_dependents(state, id);
    if dependents.is_empty() {
        return Ok(());
    }
    Err((
        StatusCode::CONFLICT,
        Json(json!({
            "error": format!("'{id}' is required by: {}", dependents.join(", ")),
            "dependents": dependents,
        })),
    )
        .into_response())
}
