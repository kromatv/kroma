//! `GET /api/home` the generated home screen: an ordered list of [`Section`]s
//! (For You, "because you watched …", themed rows, trending, recently added),
//! assembled + de-duplicated server-side so clients render them generically.

use std::sync::Arc;

use axum::extract::{Query, State};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::media::ListView;
use crate::api::visibility::AuthViewer;
use crate::api::util::query;
use crate::api::{etag, visibility};
use crate::i18n::ReqLocale;
use crate::model::{CardSection, Section};
use crate::services::sections::{self, BandAsk, Browse};
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/home", get(home))
        .route("/home/featured", get(featured))
        .route("/home/band", get(band))
        .route_layer(axum::middleware::from_fn(etag::revalidate))
}

#[derive(Debug, Deserialize)]
pub struct HomeQuery {
    pub view: Option<ListView>,
    /// The layouts the client draws beyond a rail, comma-separated:
    /// `hero,spotlight,ranked,wide`.
    pub layouts: Option<String>,
}

/// `GET /api/home` (Bearer) → `Section[]`, or with `?view=card` →
/// `CardSection[]`: every entry slimmed to what a poster draws. Personalized to
/// the caller and remembered between visits (see `services::sections::home`);
/// titles are localized via `Accept-Language`.
///
/// Every section says how it asks to be drawn. A client names the layouts it
/// draws in `?layouts=`; one that names none is served rails only, so a client
/// released before layouts existed keeps the page it knows how to draw.
pub async fn home(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ReqLocale(locale): ReqLocale,
    Query(q): Query<HomeQuery>,
) -> Response {
    let gen_state = state.clone();
    let user_id = viewer.user.id.clone();
    match query(&state.db, move |pool| {
        Ok(sections::home(&gen_state, &pool, locale, &user_id))
    })
    .await
    {
        Ok(list) => {
            let list = visibility::keep_sections(&viewer, list);
            sections::note_shown(&state, &viewer.user.id, &list);
            let list = sections::adapt(&list, sections::Accepts::parse(q.layouts.as_deref()));
            match q.view {
                Some(ListView::Card) => Json(cards(&list)).into_response(),
                None => Json(list).into_response(),
            }
        }
        Err(resp) => resp,
    }
}

fn cards(list: &[Section]) -> Vec<CardSection> {
    list.iter().cloned().map(CardSection::from).collect()
}

/// `GET /api/home/featured` (Bearer) → `SectionItem | null`: today's hero pick
/// (see `services::sections::featured`). `null` means an empty catalog or a
/// read failure, which is always logged server-side.
pub async fn featured(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ReqLocale(locale): ReqLocale,
) -> Response {
    let gen_state = state.clone();
    let user_id = viewer.user.id.clone();
    match query(&state.db, move |pool| {
        Ok(sections::hero(&gen_state, &pool, locale, &user_id))
    })
    .await
    {
        Ok(hero) => Json(visibility::keep_section_item(&viewer, hero)).into_response(),
        Err(resp) => resp,
    }
}

#[derive(Debug, Deserialize)]
pub struct BandQuery {
    pub browse: Browse,
    pub view: Option<ListView>,
}

/// `GET /api/home/band?browse=movies|shows` (Bearer) → `Section | null`, or with
/// `?view=card` → `CardSection | null`: the spotlight section of the films or
/// the series page, a title picked for the caller on one day and a collection
/// of that kind on the next. `null` when nothing of that kind is worth it.
pub async fn band(
    State(state): State<SharedState>,
    (AuthViewer(viewer), ReqLocale(locale)): (AuthViewer, ReqLocale),
    Query(q): Query<BandQuery>,
) -> Response {
    let gen_state = state.clone();
    let user_id = viewer.user.id.clone();
    let browse = q.browse;
    let built = query(&state.db, move |pool| {
        let ask = BandAsk { user_id: &user_id, locale, browse };
        Ok(sections::band(&gen_state, &pool, ask))
    })
    .await;
    match built {
        Ok(band) => {
            let kept = visibility::keep_sections(&viewer, Arc::new(band.into_iter().collect()));
            let band = kept.first().cloned();
            match q.view {
                Some(ListView::Card) => Json(band.map(CardSection::from)).into_response(),
                None => Json(band).into_response(),
            }
        }
        Err(resp) => resp,
    }
}
