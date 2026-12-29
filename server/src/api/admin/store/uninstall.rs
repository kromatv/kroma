use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use kroma_module_store::events;
use kroma_module_store::uninstall::{enabled_dependents, remove_module};
use serde_json::json;
use tokio::task::JoinError;

use crate::api::admin::module_call::ModuleCall;
use crate::api::admin::module_work::bad;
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
    let removed = tokio::task::spawn_blocking(move || remove_module(&sup, &state, &id)).await;
    closed(&op, removed)
}

fn closed(
    op: &events::Op,
    removed: Result<anyhow::Result<()>, JoinError>,
) -> Result<Response, Response> {
    let failure = removed
        .unwrap_or_else(|stopped| Err(stopped.into()))
        .err()
        .map(|why| format!("uninstall failed: {why:#}"));
    op.finish(failure.as_deref());
    match failure {
        None => Ok(Json(json!({ "ok": true })).into_response()),
        Some(why) => Err(bad(&why)),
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

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;
    use crate::api::test_support::test_app;

    #[tokio::test]
    async fn a_removal_that_breaks_half_way_is_still_said_to_be_over() {
        let t = test_app();
        let op = events::Op::begin(&t.state, "uninstall", "tv.x.app", json!([]));
        let mut heard = t.state.events.subscribe();
        let broken = tokio::task::spawn_blocking(|| panic!("a removal that breaks")).await;

        let answer = closed(&op, broken).unwrap_err();

        assert_eq!(answer.status(), StatusCode::BAD_REQUEST);
        let last = heard.try_recv().unwrap();
        let last: Value = serde_json::from_str(last.payload_unrouted()).unwrap();
        assert_eq!(last["type"], json!("module.op.finished"));
        assert_eq!(last["ok"], json!(false));
    }
}
