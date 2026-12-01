//! `/downloads/{id}/candidates` and `/downloads/{id}/link` correcting which
//! title a download is for.

use kroma::axum::extract::{Path as AxPath, Query as AxQuery, State};
use kroma::axum::http::StatusCode;
use kroma::axum::response::{IntoResponse, Response};
use kroma::axum::routing::get;
use kroma::axum::{Json, Router};
use kroma::{Ctx, Error, Host};
use serde::Deserialize;
use serde_json::json;

use kroma::host::{blocking, AuthUser, HostStorage};

use super::require_downloads;
use crate::db::{self, DownloadLink};
use crate::downloads::matching;
use crate::{LinkBody, MatchCandidateView, MatchSource};

pub fn plain() -> Router<Host> {
    Router::new()
        .route("/downloads/candidates", get(search_titles::<Host>))
        .route("/downloads/{id}/candidates", get(candidates::<Host>))
}

#[derive(Debug, Deserialize)]
pub struct TitleSearchParams {
    q: String,
    #[serde(default)]
    kind: Option<String>,
    #[serde(default)]
    year: Option<u32>,
}

/// `GET /downloads/candidates?q=` ranked titles for words an operator typed,
/// with no download row yet. This is what the manual-add flow pins a title with
/// before anything has been queued.
pub async fn search_titles<S: HostStorage + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
    AxQuery(params): AxQuery<TitleSearchParams>,
) -> Result<Response, Response> {
    require_downloads(&user).map_err(IntoResponse::into_response)?;
    let kind = params.kind.unwrap_or_else(|| "movie".to_string());
    let results = ranked_view(&state, &params.q, &kind, params.year);
    Ok(Json(json!({
        "query": params.q,
        "kind": kind,
        "year": params.year,
        "currentTmdbId": Option::<u64>::None,
        "pinned": false,
        "results": results,
    }))
    .into_response())
}

fn ranked_view<S: HostStorage>(
    state: &S,
    query: &str,
    kind: &str,
    year: Option<u32>,
) -> Vec<MatchCandidateView> {
    state
        .metadata_candidates(query, kind, year)
        .into_iter()
        .map(|c| MatchCandidateView {
            tmdb_id: c.tmdb_id,
            kind: if kind == "movie" { "movie" } else { "show" }.to_string(),
            title: c.title,
            year: c.year,
            overview: c.overview,
            poster_url: c.poster_url,
            score: f64::from(c.score),
        })
        .collect()
}

#[derive(Debug, Deserialize)]
pub struct CandidateParams {
    #[serde(default)]
    q: Option<String>,
    /// `movie` | `show`. Falls back to what the release name looks like.
    #[serde(default)]
    kind: Option<String>,
}

/// `GET /downloads/{id}/candidates` ranked titles this download could be for.
pub async fn candidates<S: HostStorage + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
    AxPath(id): AxPath<String>,
    AxQuery(params): AxQuery<CandidateParams>,
) -> Result<Response, Response> {
    require_downloads(&user).map_err(IntoResponse::into_response)?;
    let ledger = state.db().clone();
    let row = blocking(move || {
        let conn = ledger.get()?;
        Ok(db::get_download(&conn, &id)?)
    })
    .await?
    .ok_or_else(|| state.lerr(&user, StatusCode::NOT_FOUND, "error.downloadNotFound"))?;

    let shape = matching::shape_of(&row.release_title);
    let query = params
        .q
        .as_deref()
        .map(str::trim)
        .filter(|q| !q.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| shape.title.clone());
    let kind = params.kind.unwrap_or_else(|| shape.kind.clone());
    let current = row.tmdb_id;
    let results = ranked_view(&state, &query, &kind, shape.year);
    Ok(Json(json!({
        "query": query,
        "kind": kind,
        "year": shape.year,
        "currentTmdbId": current,
        "pinned": row.match_source == Some(MatchSource::Pinned),
        "results": results,
    }))
    .into_response())
}

fn valid_kind(kind: &str) -> bool {
    matches!(kind, "movie" | "season" | "episode")
}

/// `PUT /downloads/{id}/link` pin the title, at any stage of the download.
#[kroma::put("/downloads/{id}/link")]
pub async fn link(ctx: Ctx, user: kroma::User, id: String, body: LinkBody) -> kroma::Result {
    require_downloads(&user)?;
    let link = pinned(body)?;
    let ledger = (**ctx).db().clone();
    let found = kroma::blocking(move || Ok(db::link_download(&ledger, &id, &link)?)).await?;
    match found {
        true => Ok(()),
        false => Err(Error::not_found("error.downloadNotFound")),
    }
}

fn pinned(body: LinkBody) -> kroma::Result<DownloadLink> {
    if !valid_kind(&body.kind) {
        return Err(unprocessable("kind must be movie, season or episode"));
    }
    if body.kind != "movie" && body.season.is_none() {
        return Err(unprocessable("a season or episode download needs a season number"));
    }
    Ok(DownloadLink {
        kind: body.kind,
        tmdb_id: body.tmdb_id,
        title: body.title,
        year: body.year,
        season: body.season,
        episodes: body.episodes,
        source: MatchSource::Pinned,
    })
}

fn unprocessable(why: &'static str) -> Error {
    Error::new(StatusCode::UNPROCESSABLE_ENTITY, why)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_three_row_shapes_are_accepted() {
        assert!(valid_kind("movie"));
        assert!(valid_kind("season"));
        assert!(valid_kind("episode"));
        assert!(!valid_kind("show"));
        assert!(!valid_kind(""));
    }
}
