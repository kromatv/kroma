//! `/api/discover/*` TMDB discovery for the request flow: search titles the
//! library may not have, trending for the empty state, a title detail (with the
//! season list for the picker) and one season's episodes. Every result is
//! flagged against the local catalog + open requests so cards render Play /
//! chip / Demander directly. Gated on `requests.create`.

mod asked;
mod flags;

use axum::extract::{Path, Query};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::json;

use crate::api::error::{json_error, lerr};
use crate::api::util::blocking;
use crate::api::visibility::{self, Title, Viewer};
use crate::i18n;
use crate::infra::metadata::discover::DiscoverScope;
use crate::infra::metadata::title_detail::{title_detail, TitleAsk};
use crate::model::{DiscoverDetail, DiscoverEpisode, DiscoverResponse, RequestKind};
use crate::state::SharedState;

use asked::Asked;
use flags::flag_detail;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/discover/search", get(search))
        .route("/discover/trending", get(trending))
        .route("/discover/{kind}/{tmdb_id}", get(detail))
        .route("/discover/tv/{tmdb_id}/season/{season}", get(season))
}

fn scope_from_type(kind: Option<&str>) -> DiscoverScope {
    match kind {
        Some("movie") => DiscoverScope::Movies,
        Some("tv" | "show") => DiscoverScope::Shows,
        _ => DiscoverScope::All,
    }
}

#[derive(Debug, Deserialize)]
pub struct SearchParams {
    #[serde(default)]
    q: String,
    #[serde(rename = "type")]
    kind: Option<String>,
    page: Option<u32>,
}

pub async fn search(
    asked: Asked,
    Query(params): Query<SearchParams>,
) -> Result<Response, Response> {
    let query = params.q.trim().to_string();
    if query.is_empty() {
        return Ok(Json(DiscoverResponse {
            results: Vec::new(),
            page: 1,
            total_pages: 1,
        })
        .into_response());
    }
    let scope = scope_from_type(params.kind.as_deref());
    let page = params.page.unwrap_or(1);
    let source = asked.source(scope);
    asked
        .flagged(move || {
            source
                .reader()
                .search(scope, &query, page)
                .map_err(|()| anyhow::anyhow!("TMDB search failed"))
        })
        .await
}

#[derive(Debug, Deserialize)]
pub struct TrendingParams {
    #[serde(rename = "type")]
    kind: Option<String>,
    page: Option<u32>,
}

/// `GET /api/discover/trending?type=&page=` this week's trending titles. No
/// `type` is the provider's own pages of films and shows together, the first of
/// them held for an hour for the discover rails; `type=movie|tv` pages through
/// one deep list of a kind, [`trending_lists::PAGE_SIZE`] titles at a time.
pub async fn trending(
    asked: Asked,
    Query(params): Query<TrendingParams>,
) -> Result<Response, Response> {
    let scope = scope_from_type(params.kind.as_deref());
    let page = params.page.unwrap_or(1);
    let source = asked.source(scope);
    let engine = asked.state.clone();
    if scope != DiscoverScope::All {
        return asked
            .flagged(move || engine.trending_lists.page(&source, page))
            .await;
    }
    engine.trending_lists.warm(&source.key, &source.language);
    if page <= 1 {
        return asked
            .flagged(move || engine.trending_lists.first_page(&source))
            .await;
    }
    asked
        .flagged(move || {
            source
                .reader()
                .trending(scope, page)
                .map_err(|()| anyhow::anyhow!("TMDB trending failed"))
        })
        .await
}

/// `GET /api/discover/{movie|tv}/:tmdbId` detail + seasons + availability.
pub async fn detail(
    asked: Asked,
    Path((kind, tmdb_id)): Path<(String, u64)>,
) -> Result<Response, Response> {
    let kind = match kind.as_str() {
        "movie" => RequestKind::Movie,
        "tv" | "show" => RequestKind::Show,
        _ => return Err(json_error(StatusCode::NOT_FOUND, "unknown media type")),
    };
    let Asked { state, viewer, .. } = &asked;
    visibility::gate(state, viewer, Title::Tmdb(kind, tmdb_id)).await?;
    let ask = asked.title(kind, tmdb_id);
    let (engine, reader) = (state.clone(), viewer.clone());
    let found = blocking(move || read_detail(&engine, &reader, ask)).await?;
    let mut detail = found.ok_or_else(|| {
        let locale = i18n::user_locale(&viewer.user);
        lerr(locale, StatusCode::NOT_FOUND, "error.itemNotFound")
    })?;
    visibility::keep_discovered(state, viewer, &mut detail.similar).await?;
    Ok(Json(detail).into_response())
}

fn read_detail(
    state: &SharedState,
    viewer: &Viewer,
    ask: TitleAsk,
) -> anyhow::Result<Option<DiscoverDetail>> {
    let detail = title_detail(&state.db, ask)?;
    let conn = state.db.get()?;
    detail.map(|d| flag_detail(&conn, d, viewer)).transpose()
}

/// `GET /api/discover/tv/:tmdbId/season/:season` the episodes of one season, in
/// the viewer's language. A season TMDB cannot answer is an empty list.
pub async fn season(
    asked: Asked,
    Path((tmdb_id, season)): Path<(u64, u32)>,
) -> Result<Response, Response> {
    let show = Title::Tmdb(RequestKind::Show, tmdb_id);
    visibility::gate(&asked.state, &asked.viewer, show).await?;
    let source = asked.source(DiscoverScope::Shows);
    let found = blocking(move || Ok(source.reader().season(tmdb_id, season))).await?;
    let episodes: Vec<DiscoverEpisode> = found.episodes.into_iter().map(Into::into).collect();
    Ok(Json(json!({ "episodes": episodes })).into_response())
}
