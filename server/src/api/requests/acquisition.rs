//! The acquisition surface of a request: the live indexer sweep, the release it
//! picks, and the manual grab. Every one of them is forwarded to whichever module
//! answers the `acquisition` point, as opaque JSON.

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::api::error::{json_error, lerr};
use crate::api::extract::AuthUser;
use crate::api::point;
use crate::model::{Permission, User};
use crate::services::jobs::TriggerError;
use crate::state::SharedState;

use super::{require, service};

mod release;
mod scope;

use release::best_release;
use scope::ScopeParams;

const ACQUISITION: &str = "acquisition";
const SEARCH_JOB: &str = "acquisition.search";

// Resolving IS the gate: with no module installed, enabled and answering the
// point, search/grab 404 everywhere.
fn require_acquisition_point(
    state: &SharedState,
    user: &User,
) -> Result<kroma_module_host::Resolver, Response> {
    require(user, Permission::RequestsManage)?;
    point::require(state, user, ACQUISITION)
}

fn search_at(
    resolve: &kroma_module_host::Resolver,
    id: &str,
    scope: &Value,
) -> anyhow::Result<Value> {
    kroma_module_host::call_point(
        resolve,
        ACQUISITION,
        "search",
        &json!({ "request_id": id, "scope": scope }),
    )
}

fn grab_at(
    resolve: &kroma_module_host::Resolver,
    (id, scope): (&str, &Value),
    (guid, indexer_id): (&str, &str),
) -> anyhow::Result<String> {
    kroma_module_host::call_point(
        resolve,
        ACQUISITION,
        "grab",
        &json!({
            "request_id": id,
            "scope": scope,
            "guid": guid,
            "indexer_id": indexer_id,
        }),
    )
}

/// `POST /api/requests/search-missing` (requests.manage) "Search all missing":
/// kick the acquisition search pass now, which auto-grabs the best release for
/// every aired-but-open wanted row. Requires the Acquisition module (it
/// registered the `acquisition.search` job); returns the job run id, or 409 when
/// a pass is already running.
pub async fn search_all_missing(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    require(&user, Permission::RequestsManage)?;
    let disabled = || {
        let locale = crate::i18n::user_locale(&user);
        lerr(locale, StatusCode::NOT_FOUND, "error.moduleDisabled")
    };
    let job = state.jobs.resolve(SEARCH_JOB).ok_or_else(disabled)?;
    match state.jobs.trigger(state.clone(), job, "manual") {
        Ok(run_id) => Ok(Json(json!({ "runId": run_id })).into_response()),
        Err(TriggerError::AlreadyRunning) => Err(json_error(
            StatusCode::CONFLICT,
            "a search pass is already running",
        )),
        Err(TriggerError::Unknown) => Err(disabled()),
    }
}

/// `POST /api/requests/:id/auto-search` (requests.manage) "search this title and
/// grab the best": run the interactive sweep for one request, pick the top
/// accepted, grabbable release, and grab it. This is the per-title "ask to watch"
/// button on the missing list. Slow (a live indexer sweep); the UI shows a
/// spinner. Returns `{ grabbed, title? }`.
pub async fn auto_search_one(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    let resolve = require_acquisition_point(&state, &user)?;
    let grabbed = service(move || {
        let scope = json!({ "kind": "all" });
        let view = search_at(&resolve, &id, &scope)?;
        let Some(best) = best_release(&view) else {
            return Ok(None);
        };
        grab_at(&resolve, (&id, &scope), (&best.guid, &best.indexer_id))?;
        Ok(Some(best.title.unwrap_or_default()))
    })
    .await?;
    match grabbed {
        Some(title) => Ok(Json(json!({ "grabbed": true, "title": title })).into_response()),
        None => Ok(Json(json!({ "grabbed": false })).into_response()),
    }
}

/// `GET /api/requests/:id/search` (requests.manage) live interactive search:
/// sweep every enabled indexer for this request's targets, narrowed to
/// `?scope=all|movie|season|episode` (+ `&season=`/`&episode=`), and return
/// scored releases + rejects with reasons. Network-heavy (one or more Torznab
/// round trips per indexer); the UI shows a spinner.
pub async fn interactive_search(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
    Query(params): Query<ScopeParams>,
) -> Result<Response, Response> {
    let resolve = require_acquisition_point(&state, &user)?;
    let scope = params.ask()?;
    let view = service(move || search_at(&resolve, &id, &scope)).await?;
    Ok(Json(view).into_response())
}

/// The manual-grab body (one release from the last interactive search, under
/// the scope that search ran with).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrabBody {
    guid: String,
    indexer_id: String,
    #[serde(flatten, default)]
    scope: ScopeParams,
}

/// `POST /api/requests/:id/grab` (requests.manage) manually grab one release
/// from the last interactive search of this request.
pub async fn grab(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
    Json(body): Json<GrabBody>,
) -> Result<Response, Response> {
    let resolve = require_acquisition_point(&state, &user)?;
    let scope = body.scope.ask()?;
    // The module enqueues (fast) and backgrounds the slow torrent add, so the
    // request returns right away.
    let rid = id.clone();
    service(move || grab_at(&resolve, (&rid, &scope), (&body.guid, &body.indexer_id))).await?;
    Ok(Json(json!({ "ok": true, "id": id })).into_response())
}

#[cfg(test)]
mod tests;
