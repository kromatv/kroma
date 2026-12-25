//! The artwork behind the sign-in screen, the deliberate exception to "no
//! catalogue data before a session": a small sample of covers, never a listing.

use axum::extract::{Path, Query, State};
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde::Deserialize;

use crate::api::images::{self, ImageQuery};
use crate::api::remote_art;
use crate::api::util::blocking;
use crate::i18n::ContentLocale;
use crate::model::SplashEntry;
use crate::services::auth::random_u32;
use crate::services::splash::{self, Picture};
use crate::state::SharedState;

const A_WHILE: HeaderValue = HeaderValue::from_static("private, max-age=600");

pub fn routes() -> Router<SharedState> {
    Router::new().route("/splash", get(covers))
}

#[derive(Debug, Deserialize)]
pub struct SplashQuery {
    pub draw: Option<u32>,
}

/// `GET /api/splash` → `SplashEntry[]`: a sample of backdrop art with
/// title/year captions, for the sign-in screen's ambient slideshow. The sample
/// is small and random on every call, so the catalogue stays unlistable without
/// a session. A library with little artwork, or none, has the sample filled with
/// what the world watches this week, each marked `trending`.
///
/// `?draw=` names a sample: `/api/images/splash/:draw` is the picture of its
/// first cover, which a page can ask for before it has read this answer.
pub async fn covers(
    State(state): State<SharedState>,
    ContentLocale(locale): ContentLocale,
    Query(asked): Query<SplashQuery>,
) -> Result<Response, Response> {
    let mut covers = drawn(&state, locale, asked.draw.unwrap_or_else(random_u32)).await?;
    if let (Some(draw), Some(first)) = (asked.draw, covers.first_mut()) {
        if Picture::of(first).is_some() {
            first.backdrop_url = format!("/api/images/splash/{draw}");
        }
    }
    Ok(Json(covers).into_response())
}

/// `GET /api/images/splash/:draw?w=` → the picture of the first cover
/// `/api/splash?draw=` answers with, at the width [`images::image`] cuts it to.
/// Empty when there is no such cover.
pub async fn first_picture(
    State(state): State<SharedState>,
    ContentLocale(locale): ContentLocale,
    (Path(draw), size): (Path<u32>, Query<ImageQuery>),
) -> Result<Response, Response> {
    let covers = drawn(&state, locale, draw).await?;
    let mut answer = match covers.first().and_then(Picture::of) {
        Some(Picture::Kept(name)) => images::image(State(state), Path(name.into()), size).await,
        Some(Picture::Hosted(art)) => remote_art::served(&state, art).await,
        None => return Ok(StatusCode::NO_CONTENT.into_response()),
    };
    if !answer.status().is_success() {
        return Ok(StatusCode::NO_CONTENT.into_response());
    }
    answer.headers_mut().insert(header::CACHE_CONTROL, A_WHILE);
    Ok(answer)
}

async fn drawn(
    state: &SharedState,
    locale: &'static str,
    draw: u32,
) -> Result<Vec<SplashEntry>, Response> {
    let state = state.clone();
    blocking(move || splash::covers(&state, locale, draw)).await
}
