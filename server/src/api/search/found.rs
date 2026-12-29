//! The titles behind the ids a search ranked.

use std::collections::HashMap;

use anyhow::Result;

use crate::api::dto::SearchHit;
use crate::db::{self, Pool};
use crate::model::{MediaItem, show_card};
use crate::services::search::{Hit, HitKind};
use crate::state::SharedState;

/// How the titles of a list are told: whole, or as much of each as a poster
/// draws, and in which language.
#[derive(Clone, Copy)]
pub struct Told {
    pub card: bool,
    pub locale: &'static str,
}

/// The title behind each of `hits`, in that order. A card comes out of the
/// listings while they are held, but for an episode's, which is in none.
pub fn titles(engine: &SharedState, hits: &[Hit], told: Told) -> Result<Vec<SearchHit>> {
    let found = if told.card { cards } else { whole };
    let mut found: HashMap<String, SearchHit> = found(engine, hits, told.locale)?
        .into_iter()
        .map(|hit| (hit.id().to_string(), hit))
        .collect();
    Ok(hits.iter().filter_map(|hit| found.remove(&hit.id)).collect())
}

fn cards(engine: &SharedState, hits: &[Hit], locale: &'static str) -> Result<Vec<SearchHit>> {
    let (pool, listings) = (&engine.db, &engine.listings);
    let films = listings.picked_cards(pool, locale, &ids_of(hits, HitKind::Movie))?;
    let shows = listings.picked_shows(pool, locale, &ids_of(hits, HitKind::Show))?;
    let episodes = items(pool, locale, &ids_of(hits, HitKind::Episode))?;
    let films = films.into_iter().map(|item| SearchHit::MovieCard { item });
    let shows = shows.into_iter().map(|show| SearchHit::Show { show: show_card(show) });
    let episodes = episodes.into_iter().map(|item| SearchHit::EpisodeCard { item: item.into() });
    Ok(films.chain(shows).chain(episodes).collect())
}

fn whole(engine: &SharedState, hits: &[Hit], locale: &'static str) -> Result<Vec<SearchHit>> {
    let pool = &engine.db;
    let films = items(pool, locale, &ids_of(hits, HitKind::Movie))?;
    let shows = engine.listings.picked_shows(pool, locale, &ids_of(hits, HitKind::Show))?;
    let episodes = items(pool, locale, &ids_of(hits, HitKind::Episode))?;
    let films = films.into_iter().map(|item| SearchHit::Movie { item });
    let shows = shows.into_iter().map(|show| SearchHit::Show { show });
    let episodes = episodes.into_iter().map(|item| SearchHit::Episode { item });
    Ok(films.chain(shows).chain(episodes).collect())
}

fn items(pool: &Pool, locale: &str, ids: &[String]) -> Result<Vec<MediaItem>> {
    let mut items = db::get_items_by_ids(pool, ids)?;
    db::localize::overlay_items(pool, &mut items, locale)?;
    Ok(items)
}

fn ids_of(hits: &[Hit], kind: HitKind) -> Vec<String> {
    let kept = hits.iter().filter(|hit| hit.kind == kind);
    kept.map(|hit| hit.id.clone()).collect()
}
