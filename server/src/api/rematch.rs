//! `/api/rematch/*` correcting a wrong TMDB match on one catalog element, behind
//! `library.manage`: list ranked TMDB candidates, or pin/clear one. Pinning
//! re-enriches in the background; the response is an ack and clients pick up the
//! change from the `ItemUpdated` / `ShowUpdated` event.

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;

use crate::api::permission::LibraryManager;
use crate::api::error::lerr;
use crate::api::util::blocking;
use crate::i18n;
use crate::model::{MatchCandidates, User};
use crate::services::rematch::{self, Subject};
use crate::state::SharedState;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/rematch/{kind}/{id}/candidates", get(candidates))
        .route("/rematch/{kind}/{id}", post(apply))
}

fn subject_of(user: &User, kind: &str) -> Result<Subject, Response> {
    Subject::parse(kind)
        .ok_or_else(|| lerr(i18n::user_locale(user), StatusCode::NOT_FOUND, "error.itemNotFound"))
}

#[derive(Debug, Deserialize)]
pub struct CandidateParams {
    q: Option<String>,
}

/// `GET /api/rematch/{kind}/{id}/candidates?q=` ranked TMDB candidates.
pub async fn candidates(
    State(state): State<SharedState>,
    LibraryManager(user): LibraryManager,
    Path((kind, id)): Path<(String, String)>,
    Query(params): Query<CandidateParams>,
) -> Result<Json<MatchCandidates>, Response> {
    let subject = subject_of(&user, &kind)?;
    let out = blocking(move || rematch::candidates(&state, subject, &id, params.q.as_deref()));
    out.await.map(Json)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyBody {
    tmdb_id: Option<u64>,
}

/// `POST /api/rematch/{kind}/{id}` pin (or clear) the match and re-enrich.
pub async fn apply(
    State(state): State<SharedState>,
    LibraryManager(user): LibraryManager,
    Path((kind, id)): Path<(String, String)>,
    Json(body): Json<ApplyBody>,
) -> Result<Response, Response> {
    let subject = subject_of(&user, &kind)?;
    blocking(move || rematch::apply(&state, subject, &id, body.tmdb_id)).await?;
    Ok(StatusCode::ACCEPTED.into_response())
}
