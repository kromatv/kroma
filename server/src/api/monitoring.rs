//! `/api/monitoring`: the titles the server wants to hold, and how a show's
//! episodes join that want. `library.manage` only.

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use serde_json::json;

use crate::api::error::json_error;
use crate::api::permission::LibraryManager;
use crate::api::util::{query, service};
use crate::db;
use crate::i18n::AskedLocale;
use crate::model::{
    BulkMonitorBody, EpisodeMonitoringBody, MonitorBody, MonitoredTitle, RequestKind,
    RequestLedgerView, SearchUnitsBody, SeasonLedgerView,
};
use crate::services::{monitoring, request_ledger, settings};
use crate::state::SharedState;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/monitoring", get(list))
        .route("/monitoring/library", get(library))
        .route("/monitoring/bulk", post(bulk))
        .route(
            "/monitoring/{kind}/{tmdb_id}",
            get(one).put(monitor).delete(unmonitor),
        )
        .route("/monitoring/{kind}/{tmdb_id}/followed", get(followed))
        .route("/monitoring/{kind}/{tmdb_id}/ledger", get(ledger))
        .route(
            "/monitoring/{kind}/{tmdb_id}/ledger/{season}",
            get(season_ledger),
        )
        .route("/monitoring/{kind}/{tmdb_id}/episodes", put(episodes))
        .route("/monitoring/{kind}/{tmdb_id}/search", post(search))
}

fn kind_of(raw: &str) -> Result<RequestKind, Response> {
    RequestKind::parse(raw).ok_or_else(|| json_error(StatusCode::BAD_REQUEST, "unknown kind"))
}

pub async fn list(
    State(state): State<SharedState>,
    _: LibraryManager,
) -> Result<Response, Response> {
    let today = crate::services::requests::today_ymd();
    let titles = query(&state.db, move |pool| {
        let conn = pool.get()?;
        Ok(db::monitored_summaries(&conn, &today)?)
    })
    .await?;
    Ok(Json(titles).into_response())
}

pub async fn library(
    State(state): State<SharedState>,
    _: LibraryManager,
) -> Result<Response, Response> {
    let today = crate::services::requests::today_ymd();
    let shared = state.clone();
    let rows = query(&state.db, move |pool| {
        let held = shared.listings.library_titles(&pool)?;
        let conn = pool.get()?;
        Ok(db::library_index(&conn, held.to_vec(), &today)?)
    })
    .await?;
    Ok(Json(rows).into_response())
}

/// `GET /api/monitoring/:kind/:tmdbId`: how a title is monitored, or 404.
pub async fn one(
    State(state): State<SharedState>,
    _: LibraryManager,
    Path((kind, tmdb_id)): Path<(String, u64)>,
) -> Result<Response, Response> {
    match monitored(&state, &kind, tmdb_id).await? {
        Some(title) => Ok(Json(title).into_response()),
        None => Err(json_error(StatusCode::NOT_FOUND, "not monitored")),
    }
}

/// `GET /api/monitoring/:kind/:tmdbId/followed`: `true` when the title is monitored, and
/// `false` when it is not, where [`one`] answers 404.
pub async fn followed(
    State(state): State<SharedState>,
    _: LibraryManager,
    Path((kind, tmdb_id)): Path<(String, u64)>,
) -> Result<Json<bool>, Response> {
    let title = monitored(&state, &kind, tmdb_id).await?;
    Ok(Json(title.is_some()))
}

async fn monitored(
    state: &SharedState,
    kind: &str,
    tmdb_id: u64,
) -> Result<Option<MonitoredTitle>, Response> {
    let kind = kind_of(kind)?;
    let title = query(&state.db, move |pool| {
        let conn = pool.get()?;
        Ok(db::get_monitored(&conn, kind, tmdb_id)?)
    });
    title.await
}

#[derive(serde::Serialize)]
pub struct MonitorResult {
    #[serde(flatten)]
    title: MonitoredTitle,
    #[serde(skip_serializing_if = "Option::is_none")]
    search: Option<crate::model::SearchNow>,
}

/// `PUT /api/monitoring/:kind/:tmdbId`: monitor a title, or change how. With
/// `searchNow`, the answer also carries whether the search started.
pub async fn monitor(
    State(state): State<SharedState>,
    LibraryManager(user): LibraryManager,
    Path((kind, tmdb_id)): Path<(String, u64)>,
    Json(body): Json<MonitorBody>,
) -> Result<Json<MonitorResult>, Response> {
    let kind = kind_of(&kind)?;
    let result = service(move || {
        let title = monitoring::monitor(&state, kind, tmdb_id, &body, Some(&user.id))?;
        let look = || monitoring::search_now(&state, kind, tmdb_id, &[]);
        let search = body.search_now.then(look).transpose()?;
        Ok(MonitorResult { title, search })
    });
    result.await.map(Json)
}

pub async fn unmonitor(
    State(state): State<SharedState>,
    _: LibraryManager,
    Path((kind, tmdb_id)): Path<(String, u64)>,
) -> Result<Response, Response> {
    let kind = kind_of(&kind)?;
    let removed = service(move || monitoring::unmonitor(&state, kind, tmdb_id)).await?;
    Ok(Json(json!({ "ok": removed })).into_response())
}

pub async fn episodes(
    State(state): State<SharedState>,
    _: LibraryManager,
    Path((kind, tmdb_id)): Path<(String, u64)>,
    Json(body): Json<EpisodeMonitoringBody>,
) -> Result<Json<MonitoredTitle>, Response> {
    if kind_of(&kind)? != RequestKind::Show {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "a movie has no episodes",
        ));
    }
    let title = service(move || monitoring::set_episodes(&state, tmdb_id, &body)).await;
    title.map(Json)
}

/// `POST /api/monitoring/:kind/:tmdbId/search`: look again for what the title
/// is missing, narrowed to `units` when the body names some. It asks; nothing
/// is downloaded on the caller's behalf, and a refusal carries its reason.
pub async fn search(
    State(state): State<SharedState>,
    _: LibraryManager,
    Path((kind, tmdb_id)): Path<(String, u64)>,
    body: Option<Json<SearchUnitsBody>>,
) -> Result<Response, Response> {
    let kind = kind_of(&kind)?;
    let units = body.map(|Json(b)| b.units).unwrap_or_default();
    let answer = service(move || monitoring::search_now(&state, kind, tmdb_id, &units)).await?;
    Ok(Json(answer).into_response())
}

pub async fn bulk(
    State(state): State<SharedState>,
    LibraryManager(user): LibraryManager,
    Json(body): Json<BulkMonitorBody>,
) -> Result<Response, Response> {
    if body.titles.len() > 500 {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "at most 500 titles at once",
        ));
    }
    let summary =
        service(move || Ok(monitoring::monitor_many(&state, &body, Some(&user.id)))).await?;
    let failed: Vec<serde_json::Value> = summary
        .failed
        .iter()
        .map(
            |(title, error)| json!({ "kind": title.kind, "tmdbId": title.tmdb_id, "error": error }),
        )
        .collect();
    Ok(Json(json!({ "monitored": summary.monitored, "failed": failed })).into_response())
}

pub async fn ledger(
    State(state): State<SharedState>,
    AskedLocale(reader): AskedLocale,
    _: LibraryManager,
    Path((kind, tmdb_id)): Path<(String, u64)>,
) -> Result<Json<RequestLedgerView>, Response> {
    let kind = kind_of(&kind)?;
    let language = settings::metadata_language_for(&state.settings, &state.config, reader);
    let view = service(move || request_ledger::title_ledger(&state, kind, tmdb_id, &language));
    view.await.map(Json)
}

pub async fn season_ledger(
    State(state): State<SharedState>,
    AskedLocale(reader): AskedLocale,
    _: LibraryManager,
    Path((kind, tmdb_id, season)): Path<(String, u64, u32)>,
) -> Result<Json<SeasonLedgerView>, Response> {
    kind_of(&kind)?;
    let language = settings::metadata_language_for(&state.settings, &state.config, reader);
    let view =
        service(move || request_ledger::title_season_ledger(&state, tmdb_id, season, &language));
    view.await.map(Json)
}
