use axum::extract::{FromRequestParts, Query, State};
use axum::http::request::Parts;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::dto::{one_per_title, PersonDetailResponse, PersonResponse, SearchHit};
use crate::api::util::query;
use crate::api::visibility::{AuthViewer, ShowRatings, Viewer};
use crate::db;
use crate::i18n::{AskedLocale, ContentLocale};
use crate::infra::metadata::person::{kept_page, PersonAsk, PersonPage};
use crate::model::{MediaItem, Metadata, Show};
use crate::services::settings;
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/people", get(person))
        .route("/people/details", get(details))
}

#[derive(Debug, Deserialize)]
pub struct PersonParams {
    pub name: Option<String>,
    pub library: Option<String>,
}

/// `GET /api/people?name=&library=` → [`PersonResponse`]. `name` is a person
/// id, a slug or a display name.
pub async fn person(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Query(p): Query<PersonParams>,
) -> Result<Response, Response> {
    let lookup = p.name.unwrap_or_default().trim().to_string();
    let library = p.library;

    let shared = state.clone();
    let resp = query(&state.db, move |pool| {
        let credits = shared.people.get(&pool, db::Credits::read)?;
        let Some(found) = credits.resolve(&lookup) else {
            return Ok(nobody(lookup));
        };
        warn_namesakes(&found.name, &found.namesakes);
        let mut movies = db::get_items_by_ids(&pool, &found.movie_ids)?;
        let mut shows = db::get_shows_by_ids(&pool, &found.show_ids)?;
        db::localize::overlay_items(&pool, &mut movies, locale)?;
        db::localize::overlay_shows(&pool, &mut shows, locale)?;
        Ok(PersonResponse {
            name: found.name,
            results: hits_best_known_first(movies, shows, library.as_deref(), &viewer),
        })
    })
    .await?;
    Ok(Json(resp).into_response())
}

fn nobody(name: String) -> PersonResponse {
    PersonResponse {
        name,
        ..PersonResponse::default()
    }
}

fn warn_namesakes(name: &str, namesakes: &[String]) {
    if !namesakes.is_empty() {
        tracing::warn!(
            answered_with = %name,
            ?namesakes,
            "several credited names fold to one person slug"
        );
    }
}

#[derive(Debug, Deserialize)]
pub struct NameParams {
    pub name: Option<String>,
}

/// `GET /api/people/details?name=` → [`PersonDetailResponse`]. Never an error:
/// `person` is `null` for no TMDB key, an unknown name, or a provider hiccup.
/// Under a ceiling the provider's filmography is left out: the server knows no
/// rating for a title it does not hold (BROWSE-63).
pub async fn details(
    State(state): State<SharedState>,
    reader: Reader,
    Query(p): Query<NameParams>,
) -> Result<Response, Response> {
    let lookup = p.name.unwrap_or_default().trim().to_string();
    let key = state.config.tmdb_api_key.clone();
    let Some(api_key) = key.filter(|_| !lookup.is_empty()) else {
        return Ok(described(lookup, None));
    };
    let (name, tmdb_id) = credited_person(&state, lookup).await?;
    let ask = PersonAsk {
        language: settings::metadata_language_for(&state.settings, &state.config, reader.language),
        api_key,
        name: name.clone(),
        tmdb_id,
    };
    let mut page = query(&state.db, move |pool| Ok(kept_page(&pool, ask))).await?;
    if let Some(page) = page.as_mut().filter(|_| reader.viewer.is_held()) {
        page.credits.clear();
    }
    Ok(described(name, page))
}

fn described(name: String, page: Option<PersonPage>) -> Response {
    let (person, credits) = page.map(|page| (page.person, page.credits)).unzip();
    Json(PersonDetailResponse {
        name,
        person,
        credits: credits.unwrap_or_default(),
    })
    .into_response()
}

/// Who reads a person's page: the session's viewer, and the language it asked
/// for.
pub struct Reader {
    viewer: Viewer,
    language: Option<&'static str>,
}

impl FromRequestParts<SharedState> for Reader {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let AuthViewer(viewer) = AuthViewer::from_request_parts(parts, state).await?;
        let Ok(AskedLocale(language)) = AskedLocale::from_request_parts(parts, state).await;
        Ok(Reader { viewer, language })
    }
}

async fn credited_person(
    state: &SharedState,
    lookup: String,
) -> Result<(String, Option<u64>), Response> {
    let (wanted, shared) = (lookup.clone(), state.clone());
    let found = query(&state.db, move |pool| {
        Ok(shared
            .people
            .get(&pool, db::Credits::read)?
            .resolve(&wanted))
    })
    .await?;
    // A person credited in no LOCAL title still has a page, reached from a
    // discover title's cast: there is no credit to fold, so a numeric segment is
    // the provider's own id and the only thing that can answer.
    Ok(found.map_or_else(
        || (lookup.clone(), lookup.parse::<u64>().ok()),
        |person| (person.name, person.tmdb_id),
    ))
}

fn hits_best_known_first(
    movies: Vec<MediaItem>,
    shows: Vec<Show>,
    library: Option<&str>,
    viewer: &Viewer,
) -> Vec<SearchHit> {
    let in_library = |lib: &str| library.is_none_or(|want| lib == want);
    let films = ShowRatings::new();

    let mut rows: Vec<((f32, i32), SearchHit)> = Vec::with_capacity(movies.len() + shows.len());
    for mut m in movies {
        if in_library(&m.library) && viewer.sees_item(&m, &films) {
            viewer.relabel(m.metadata.as_mut());
            let key = best_known_rank(m.metadata.as_ref(), m.year);
            rows.push((key, SearchHit::Movie { item: m }));
        }
    }
    for mut s in shows {
        if in_library(&s.library) && viewer.sees_show(&s) {
            viewer.relabel(s.metadata.as_mut());
            let key = best_known_rank(s.metadata.as_ref(), s.year);
            rows.push((key, SearchHit::Show { show: s }));
        }
    }
    rows.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    one_per_title(rows.into_iter().map(|(_, hit)| hit).collect())
}

fn best_known_rank(meta: Option<&Metadata>, year: Option<u32>) -> (f32, i32) {
    let rating = meta.and_then(|m| m.rating).unwrap_or(0.0);
    (rating, year.map(|y| y as i32).unwrap_or(0))
}
