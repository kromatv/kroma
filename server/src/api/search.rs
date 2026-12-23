//! `GET /api/search` full-text catalogue search (movies, shows, episodes).
//!
//! The match + ranking happens in-memory in [`crate::services::search`]; this
//! handler hydrates the ranked ids into full DTOs (the same shapes `/movies` and
//! `/shows` return) so clients render results with their existing card UI.

use std::collections::{HashMap, HashSet};

use axum::extract::{Query, State};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::dto::{one_per_title, PersonHit, SearchHit, SearchResponse};
use crate::api::media::ListView;
use crate::api::util::query;
use crate::api::visibility::{self, AuthViewer, Viewer};
use crate::db;
use crate::i18n::ContentLocale;
use crate::model::{SectionItem, User};
use crate::services::embeddings;
use crate::services::search::{Asker, Hit, HitKind};
use crate::services::settings;
use crate::state::SharedState;
use axum::routing::get;
use axum::Router;

pub fn routes() -> Router<SharedState> {
    Router::new().route("/search", get(search))
}

const DEFAULT_LIMIT: usize = 30;
const MAX_LIMIT: usize = 60;
// The engine builds ~12 fuzzy/prefix subqueries per token; an unbounded `q` is a
// CPU-exhaustion vector on a NAS-class box, so cap it well above any real query.
const MAX_QUERY_CHARS: usize = 128;

const IN_PROGRESS: f32 = 1.3;
const SAVED: f32 = 1.15;

const THIN: usize = 3;
const BY_MEANING: usize = 12;
const MIN_WORDS_FOR_MEANING: usize = 2;

#[derive(Debug, Deserialize)]
pub struct SearchParams {
    pub q: Option<String>,
    pub limit: Option<usize>,
    pub library: Option<String>,
    pub view: Option<ListView>,
}

/// `GET /api/search?q=&limit=&library=&view=` → ranked [`SearchResponse`]. With
/// `view=card` every hit is slimmed to what a poster draws.
pub async fn search(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    ContentLocale(locale): ContentLocale,
    Query(p): Query<SearchParams>,
) -> Result<Response, Response> {
    let ask = Ask::of(p, locale);
    if ask.q.is_empty() {
        return Ok(Json(SearchResponse {
            query: ask.q,
            results: Vec::new(),
            people: Vec::new(),
        })
        .into_response());
    }
    let titles = visibility::seen_titles(&state, &viewer).await?;
    let engine = state.clone();
    let asked = Asked {
        ask,
        viewer,
        titles,
    };
    let resp = query(&state.db, move |pool| answer(&engine, &pool, asked)).await?;
    Ok(Json(resp).into_response())
}

struct Ask {
    q: String,
    limit: usize,
    library: Option<String>,
    card: bool,
    locale: &'static str,
}

impl Ask {
    fn of(p: SearchParams, locale: &'static str) -> Ask {
        Ask {
            q: p.q
                .unwrap_or_default()
                .trim()
                .chars()
                .take(MAX_QUERY_CHARS)
                .collect(),
            limit: p.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT),
            library: p.library,
            card: matches!(p.view, Some(ListView::Card)),
            locale,
        }
    }

    fn sees(&self, viewer: &Viewer, library: &str) -> bool {
        self.library.as_deref().is_none_or(|want| library == want) && viewer.sees_library(library)
    }

    fn has_a_meaning(&self) -> bool {
        self.q.split_whitespace().count() >= MIN_WORDS_FOR_MEANING
    }
}

struct Asked {
    ask: Ask,
    viewer: Viewer,
    titles: Option<HashSet<String>>,
}

fn answer(engine: &SharedState, pool: &db::Pool, asked: Asked) -> anyhow::Result<SearchResponse> {
    let Asked {
        ask,
        viewer,
        titles,
    } = asked;
    let favoured = favoured(engine, pool, &viewer.user);
    let visible = |library: &str| ask.sees(&viewer, library);
    let asker = Asker {
        visible: &visible,
        titles: titles.as_ref(),
        favoured: &favoured,
    };
    let found = engine.search.answer(&ask.q, ask.limit, &asker);
    let mut results = one_per_title(hydrate(pool, found.hits, ask.locale)?);
    if results.len() < THIN && ask.has_a_meaning() {
        let mut near = by_meaning(engine, (pool, &ask), &results).unwrap_or_default();
        near.retain(|entry| visible(library_of(entry)) && viewer.sees_entry(entry));
        results.extend(near.into_iter().map(SearchHit::from));
    }
    relabel(&viewer, &mut results);
    if ask.card {
        results = results.into_iter().map(SearchHit::into_card).collect();
    }
    Ok(SearchResponse {
        query: ask.q,
        results,
        people: found.people.into_iter().map(PersonHit::from).collect(),
    })
}

fn favoured(state: &SharedState, pool: &db::Pool, user: &User) -> HashMap<String, f32> {
    let thresholds = settings::watch_thresholds(&state.settings);
    let mut out: HashMap<String, f32> = db::list_my_list(pool, &user.id)
        .unwrap_or_default()
        .into_iter()
        .map(|id| (id, SAVED))
        .collect();
    for id in db::continue_watching_ids(pool, &user.id, thresholds).unwrap_or_default() {
        out.insert(id, IN_PROGRESS);
    }
    out
}

fn hydrate(pool: &db::Pool, hits: Vec<Hit>, locale: &str) -> anyhow::Result<Vec<SearchHit>> {
    let mut items = db::get_items_by_ids(pool, &ids_of(&hits, |kind| kind != HitKind::Show))?;
    db::localize::overlay_items(pool, &mut items, locale)?;
    let mut shows = db::get_shows_by_ids(pool, &ids_of(&hits, |kind| kind == HitKind::Show))?;
    db::localize::overlay_shows(pool, &mut shows, locale)?;
    let mut items: HashMap<_, _> = items.into_iter().map(|i| (i.id.clone(), i)).collect();
    let mut shows: HashMap<_, _> = shows.into_iter().map(|s| (s.id.clone(), s)).collect();

    let found = hits.into_iter().filter_map(|hit| match hit.kind {
        HitKind::Show => shows.remove(&hit.id).map(|show| SearchHit::Show { show }),
        HitKind::Movie => items.remove(&hit.id).map(|item| SearchHit::Movie { item }),
        HitKind::Episode => items
            .remove(&hit.id)
            .map(|item| SearchHit::Episode { item }),
    });
    Ok(found.collect())
}

fn ids_of(hits: &[Hit], keep: impl Fn(HitKind) -> bool) -> Vec<String> {
    let kept = hits.iter().filter(|hit| keep(hit.kind));
    kept.map(|hit| hit.id.clone()).collect()
}

fn relabel(viewer: &Viewer, results: &mut [SearchHit]) {
    for hit in results {
        viewer.relabel(hit.metadata_mut());
    }
}

fn library_of(entry: &SectionItem) -> &str {
    match entry {
        SectionItem::Movie { item } => &item.library,
        SectionItem::Show { show } => &show.library,
    }
}

fn by_meaning(
    state: &SharedState,
    (pool, ask): (&db::Pool, &Ask),
    found: &[SearchHit],
) -> Option<Vec<SectionItem>> {
    let floor = embeddings::relevance_floor(&state.embedder);
    if floor >= 1.0 {
        return None;
    }
    let vector = embeddings::embed(&state.embedder, &ask.q);
    if vector.is_empty() {
        return None;
    }
    state.vectors.refresh_if_stale(pool).ok()?;
    let mut near = state.vectors.nearest(&vector, BY_MEANING, &HashSet::new());
    near.retain(|(id, score)| *score >= floor && !found.iter().any(|hit| hit.id() == id));
    let ids: Vec<&str> = near.iter().map(|(id, _)| id.as_str()).collect();
    let mut entries = db::entities_by_ids(pool, &ids).ok()?;
    let _ = db::localize::overlay_section_items(pool, &mut entries, ask.locale);
    Some(entries)
}
