//! `GET /api/home` the generated home screen: an ordered list of [`Section`]s
//! (For You, "because you watched …", themed rows, trending, recently added),
//! assembled + de-duplicated server-side so clients render them generically.

use axum::extract::{Query, State};
use axum::response::IntoResponse;
use axum::Json;
use serde::Deserialize;

use crate::api::media::ListView;
use crate::api::visibility::AuthViewer;
use crate::api::util::{Answer, query};
use crate::api::{etag, visibility};
use crate::i18n::ReqLocale;
use crate::model::{CardSection, Section};
use crate::services::jobs::now_secs;
use crate::services::sections::{self, BandAsk, Browse, BrowseSort};
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/home", get(home))
        .route("/home/featured", get(featured))
        .route("/home/bands", get(bands))
        .route_layer(axum::middleware::from_fn(etag::revalidate))
}

#[derive(Debug, Deserialize)]
pub struct HomeQuery {
    pub view: Option<ListView>,
    /// The layouts the client draws beyond a rail, comma-separated, by the
    /// names of [`Layout`](crate::model::Layout):
    /// `hero,spotlight,ranked,wide`.
    pub layouts: Option<String>,
    /// How many minutes the caller's clock is ahead of UTC.
    #[serde(rename = "utcOffset")]
    pub utc_offset: Option<i32>,
}

/// `GET /api/home` (Bearer) → `Section[]`, or with `?view=card` →
/// `CardSection[]`: every entry slimmed to what a poster draws. Personalized to
/// the caller and remembered between visits (see `services::sections::home`);
/// titles are localized via `Accept-Language`.
///
/// What follows the hour, the weekday, the season or the day follows the clock
/// `?utcOffset=` tells, and the last one told while a request says none.
///
/// Every section says how it asks to be drawn. A client names the layouts it
/// draws in `?layouts=`; one that names none is served rails only, so a client
/// released before layouts existed keeps the page it knows how to draw.
pub async fn home(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ReqLocale(locale): ReqLocale,
    Query(q): Query<HomeQuery>,
) -> Answer {
    state.home.clocks.told(&viewer.user.id, q.utc_offset);
    let gen_state = state.clone();
    let user_id = viewer.user.id.clone();
    let list = query(&state.db, move |pool| {
        Ok(sections::home(&gen_state, &pool, locale, &user_id))
    })
    .await?;
    let list = visibility::keep_sections(&viewer, list);
    sections::note_shown(&state, (&viewer.user.id, None), &list);
    let list = sections::adapt(&list, &sections::Accepts::parse(q.layouts.as_deref()));
    Ok(match q.view {
        Some(ListView::Card) => Json(cards(&list)).into_response(),
        None => Json(list).into_response(),
    })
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
) -> Answer {
    let gen_state = state.clone();
    let user_id = viewer.user.id.clone();
    let hero = query(&state.db, move |pool| {
        Ok(sections::hero(&gen_state, &pool, locale, &user_id))
    })
    .await?;
    Ok(Json(visibility::keep_section_item(&viewer, hero)).into_response())
}

#[derive(Debug, Deserialize)]
pub struct BandsQuery {
    pub browse: Browse,
    #[serde(default)]
    pub sort: BrowseSort,
    /// Days since the epoch where the viewer is. One more than a day away from
    /// the server's is not believed.
    pub day: Option<i64>,
    pub view: Option<ListView>,
    /// How many minutes the caller's clock is ahead of UTC.
    #[serde(rename = "utcOffset")]
    pub utc_offset: Option<i32>,
}

const DAY_SECS: i64 = 86_400;

fn viewer_day(asked: Option<i64>) -> i64 {
    let today = now_secs().div_euclid(DAY_SECS);
    near_day(asked, today)
}

fn near_day(asked: Option<i64>, today: i64) -> i64 {
    asked
        .filter(|day| (day - today).abs() <= 1)
        .unwrap_or(today)
}

/// `GET /api/home/bands?browse=movies|shows&sort=&day=` (Bearer) →
/// `Section[]`, or with `?view=card` → `CardSection[]`: the sections laid
/// across the films or the series grid, in the order the page lays them.
/// Titles picked for the caller, collections of that kind and rows of it, led
/// by the rows `sort` gives a sense to, turning at the caller's midnight.
pub async fn bands(
    State(state): State<SharedState>,
    (AuthViewer(viewer), ReqLocale(locale)): (AuthViewer, ReqLocale),
    Query(q): Query<BandsQuery>,
) -> Answer {
    state.home.clocks.told(&viewer.user.id, q.utc_offset);
    let gen_state = state.clone();
    let user_id = viewer.user.id.clone();
    let (browse, sort, day) = (q.browse, q.sort, viewer_day(q.day));
    let list = query(&state.db, move |pool| {
        let ask = BandAsk { user_id: &user_id, locale, browse, sort, day };
        Ok(sections::bands(&gen_state, &pool, ask))
    })
    .await?;
    let list = visibility::keep_sections(&viewer, list);
    sections::note_shown(&state, (&viewer.user.id, Some(browse)), &list);
    Ok(match q.view {
        Some(ListView::Card) => Json(cards(&list)).into_response(),
        None => Json(list.as_slice()).into_response(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_viewer_s_day_is_theirs_while_it_is_within_one_of_the_server_s() {
        let asked = |day| near_day(Some(day), 100);

        assert_eq!([asked(99), asked(100), asked(101)], [99, 100, 101]);
        assert_eq!([asked(98), asked(102), near_day(None, 100)], [100; 3]);
    }
}
