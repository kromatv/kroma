//! Catalogue browse + detail endpoints (libraries / items / movies / shows).

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::error::json_error;
use crate::api::etag;
use crate::api::sent::held;
use crate::api::stream::convert_ahead;
use crate::api::util::{blocking, query};
use crate::api::visibility::{self, AuthViewer, Title};
use crate::db;
use crate::i18n::ContentLocale;
use crate::model::{MediaCard, MediaItem};
use crate::services::pages::{self, Watching};
use crate::services::{player_files, settings};
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;

mod cards;

/// Gated by the session middleware in [`super`] so the library isn't listable
/// anonymously.
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/libraries", get(list_libraries))
        .route("/items", get(list_items))
        .route("/movies", get(list_movies))
        .route("/shows", get(list_shows))
        .route("/shows/{id}", get(get_show))
        .route("/items/{id}", get(get_item))
        .route_layer(axum::middleware::from_fn(etag::revalidate))
}

#[derive(Debug, Deserialize)]
pub struct LibraryQuery {
    pub library: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ListView {
    Card,
}

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub library: Option<String>,
    pub view: Option<ListView>,
}

/// `GET /api/libraries` → `Library[]`, narrowed to the libraries the caller was
/// granted (ACCT-20).
pub async fn list_libraries(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
) -> Result<Response, Response> {
    let mut libs = query(&state.db, move |pool| db::list_libraries(&pool)).await?;
    libs.retain(|lib| viewer.sees_library(&lib.id));
    Ok(Json(libs).into_response())
}

/// `GET /api/items` (optional `?library=`) → all playable items (movies + episodes).
pub async fn list_items(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Query(q): Query<LibraryQuery>,
) -> Result<Response, Response> {
    let mut items = query(&state.db, move |pool| {
        let mut items = db::list_items(&pool, q.library.as_deref())?;
        db::localize::overlay_items(&pool, &mut items, locale)?;
        Ok(items)
    })
    .await?;
    visibility::keep_items(&state, &viewer, &mut items).await?;
    Ok(Json(items).into_response())
}

/// `GET /api/movies` (optional `?library=`) → `MediaItem[]` (movies only), or
/// with `?view=card` → `MediaCard[]`: the slim shape a grid draws, without
/// files, tracks, cast or crew.
pub async fn list_movies(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Query(q): Query<ListQuery>,
) -> Result<Response, Response> {
    let library = q.library;
    if matches!(q.view, Some(ListView::Card)) {
        let view = cards::CardView { locale, library };
        let shared = state.clone();
        return query(&state.db, move |pool| view.answer(&shared, &pool, &viewer)).await;
    }
    let mut items = query(&state.db, move |pool| {
        let mut items = db::list_movies(&pool, library.as_deref())?;
        db::localize::overlay_items(&pool, &mut items, locale)?;
        Ok(items)
    })
    .await?;
    visibility::keep_items(&state, &viewer, &mut items).await?;
    Ok(Json(items).into_response())
}

/// `items` as JSON, each cut down to a [`MediaCard`] when the caller asked for
/// `?view=card`.
pub fn items_in_view(items: Vec<MediaItem>, view: Option<ListView>) -> Response {
    match view {
        Some(ListView::Card) => {
            let cards: Vec<MediaCard> = items.into_iter().map(MediaCard::from).collect();
            Json(cards).into_response()
        }
        None => Json(items).into_response(),
    }
}

/// `GET /api/shows` (optional `?library=`) → `Show[]`, or with `?view=card` →
/// `ShowCard[]`: without cast or crew, with the languages its episodes are heard
/// and read in. Personalises each show's `progress` (series completion) for the
/// calling account.
pub async fn list_shows(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Query(q): Query<ListQuery>,
) -> Result<Response, Response> {
    let page = Watching::of(&state, &viewer).read_in(locale);
    let cards = matches!(q.view, Some(ListView::Card));
    if cards && q.library.is_none() && viewer.takes_shared_lists() {
        return held(state, move |state| state.listings.pages.series(state, &page)).await;
    }
    let library = q.library;
    blocking(move || {
        let mut shows = pages::series(&state, &page, library.as_deref())?;
        visibility::keep_shows(&viewer, &mut shows);
        if cards {
            return Ok(Json(pages::series_cards(&state, shows)?).into_response());
        }
        Ok(Json(shows).into_response())
    })
    .await
}

/// `GET /api/shows/:id` → `{ show, seasons[] }`. Fills `show.progress` for the
/// calling account.
pub async fn get_show(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    visibility::gate(&state, &viewer, Title::Show(&id)).await?;
    let uid = viewer.user.id.clone();
    let thresholds = settings::watch_thresholds(&state.settings);
    let detail = query(&state.db, move |pool| {
        let Some(mut detail) = db::get_show(&pool, &id)? else {
            return Ok(None);
        };
        detail.show.progress =
            db::show_progress_one(&pool, (&uid, &detail.show.id), thresholds).unwrap_or(None);
        db::localize::overlay_show_detail(&pool, &mut detail, locale)?;
        Ok(Some(detail))
    })
    .await?
    .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "show not found"))?;
    let mut detail = detail;
    viewer.relabel(detail.show.metadata.as_mut());
    Ok(Json(detail).into_response())
}

/// `GET /api/items/:id` → `MediaItem`, whose subtitle list is the tracks inside
/// its file followed by the text subtitle files sitting beside it on disk.
pub async fn get_item(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    visibility::gate(&state, &viewer, Title::Item(&id)).await?;
    let beside = state.external_subtitles.clone();
    let item = query(&state.db, move |pool| {
        let Some(mut item) = db::get_item(&pool, &id)? else {
            return Ok(None);
        };
        db::localize::overlay_items(&pool, std::slice::from_mut(&mut item), locale)?;
        beside.attach(&mut item);
        Ok(Some(item))
    })
    .await?
    .ok_or_else(visibility::out_of_scope)?;
    let mut item = item;
    if let Some(abs) = item.abs_path.clone() {
        convert_ahead(&state, abs);
    }
    player_files::read_ahead(&state, &item, viewer.user.subtitle_language.as_deref());
    viewer.relabel(item.metadata.as_mut());
    Ok(Json(item).into_response())
}
