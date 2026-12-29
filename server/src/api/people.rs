use axum::extract::{FromRequestParts, Query, State};
use axum::http::request::Parts;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::dto::{one_per_title, PersonDetailResponse, PersonResponse, SearchHit};
use crate::api::media::ListView;
use crate::api::search::found::{self, Told};
use crate::api::util::query;
use crate::api::visibility::{AuthViewer, ShowRatings, Viewer};
use crate::db;
use crate::i18n::{AskedLocale, ContentLocale};
use crate::infra::metadata::person::{kept_page, PersonAsk, PersonPage};
use crate::services::search::{Hit, HitKind};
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
    pub view: Option<ListView>,
}

/// `GET /api/people?name=&library=&view=` → [`PersonResponse`]. `name` is a
/// person id, a slug or a display name. With `view=card` every title is slimmed
/// to what a poster draws.
pub async fn person(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Query(p): Query<PersonParams>,
) -> Result<Response, Response> {
    let engine = state.clone();
    let found = query(&state.db, move |_| credited(&engine, (p, locale), &viewer)).await?;
    Ok(Json(found).into_response())
}

fn credited(
    engine: &SharedState,
    (asked, locale): (PersonParams, &'static str),
    viewer: &Viewer,
) -> anyhow::Result<PersonResponse> {
    let lookup = asked.name.unwrap_or_default().trim().to_string();
    let credits = engine.people.get(&engine.db, db::Credits::read)?;
    let Some(person) = credits.resolve(&lookup) else {
        return Ok(nobody(lookup));
    };
    warn_namesakes(&person.name, &person.namesakes);
    let told = Told {
        card: matches!(asked.view, Some(ListView::Card)),
        locale,
    };
    let hits = hits_of(&person.movie_ids, &person.show_ids);
    let titles = found::titles(engine, &hits, told)?;
    Ok(PersonResponse {
        name: person.name,
        results: best_known_first(titles, asked.library.as_deref(), viewer),
    })
}

fn nobody(name: String) -> PersonResponse {
    PersonResponse {
        name,
        ..PersonResponse::default()
    }
}

fn warn_namesakes(name: &str, namesakes: &[String]) {
    if !namesakes.is_empty() {
        tracing::warn!(answered_with = %name, ?namesakes, "several credited names fold to one person slug");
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
    let provider_id = lookup.parse().ok();
    Ok(found.map_or((lookup, provider_id), |person| {
        (person.name, person.tmdb_id)
    }))
}

fn hits_of(films: &[String], shows: &[String]) -> Vec<Hit> {
    let films = films.iter().map(|id| (id, HitKind::Movie));
    let shows = shows.iter().map(|id| (id, HitKind::Show));
    films
        .chain(shows)
        .map(|(id, kind)| Hit {
            id: id.clone(),
            kind,
            show_id: None,
        })
        .collect()
}

fn best_known_first(
    titles: Vec<SearchHit>,
    library: Option<&str>,
    viewer: &Viewer,
) -> Vec<SearchHit> {
    let mut seen: Vec<SearchHit> = titles
        .into_iter()
        .filter(|title| library.is_none_or(|want| title.library() == want))
        .filter(|title| sees(viewer, title))
        .collect();
    for title in &mut seen {
        viewer.relabel(title.metadata_mut());
    }
    seen.sort_by(|a, b| {
        let known = b.best_known_rank().partial_cmp(&a.best_known_rank());
        known.unwrap_or(std::cmp::Ordering::Equal)
    });
    one_per_title(seen)
}

fn sees(viewer: &Viewer, title: &SearchHit) -> bool {
    match title {
        SearchHit::Movie { item } | SearchHit::Episode { item } => {
            viewer.sees_item(item, &ShowRatings::new())
        }
        SearchHit::MovieCard { item } | SearchHit::EpisodeCard { item } => viewer.sees_film(item),
        SearchHit::Show { show } => viewer.sees_show(show),
    }
}
