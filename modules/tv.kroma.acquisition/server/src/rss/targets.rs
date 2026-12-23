use kroma::db::WantedRow;
use kroma::domain::{MonitoredTitle, RequestKind};
use kroma_scene::ParsedRelease;

use crate::search::SearchTarget;

type Aimed = (SearchTarget, Vec<String>);

/// What the release would fill or upgrade, as a target and the rows it covers.
pub(super) fn target_for(
    title: &MonitoredTitle,
    parsed: &ParsedRelease,
    rows: &[WantedRow],
) -> Option<Aimed> {
    if title.kind == RequestKind::Movie {
        return film_target(title, rows);
    }
    let season = parsed.season?;
    if parsed.full_season {
        return pack_target(title, season, rows);
    }
    let first = parsed.episode?;
    let last = parsed.episode_end.unwrap_or(first).max(first);
    let covered: Vec<String> = (first..=last)
        .filter_map(|episode| row_of(rows, Some(season), Some(episode)))
        .map(|w| w.id.clone())
        .collect();
    if covered.is_empty() {
        return None;
    }
    let target = SearchTarget::episode(title.tmdb_id, title.title.clone(), season, first);
    Some((target, covered))
}

fn film_target(title: &MonitoredTitle, rows: &[WantedRow]) -> Option<Aimed> {
    let row = row_of(rows, None, None)?;
    let (imdb_id, name) = (row.imdb_id.clone(), title.title.clone());
    let target = SearchTarget::movie(title.tmdb_id, imdb_id, name, title.year);
    Some((target, vec![row.id.clone()]))
}

fn pack_target(title: &MonitoredTitle, season: u32, rows: &[WantedRow]) -> Option<Aimed> {
    let held: Vec<&WantedRow> = rows.iter().filter(|w| w.season == Some(season)).collect();
    if held.is_empty() {
        return None;
    }
    let target = SearchTarget::season(
        title.tmdb_id,
        title.title.clone(),
        season,
        held.len() as u32,
        Some(held.iter().filter_map(|w| w.episode).collect()),
    );
    Some((target, held.iter().map(|w| w.id.clone()).collect()))
}

fn row_of(rows: &[WantedRow], season: Option<u32>, episode: Option<u32>) -> Option<&WantedRow> {
    rows.iter()
        .find(|w| w.season == season && w.episode == episode)
}
