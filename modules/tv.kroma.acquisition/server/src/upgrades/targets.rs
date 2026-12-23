use std::collections::BTreeMap;

use kroma::db::WantedRow;
use kroma::domain::RequestKind;
use kroma_scene::QualityProfile;

use crate::rules::files::{unit_below_target, JudgedFile};
use crate::search::targets::{episode_target, movie_target, season_target};
use crate::search::SearchTarget;

/// What to search to upgrade a title: the film, or per season the pack when
/// every monitored episode there could be improved, else the episodes that
/// could.
pub(crate) fn upgrade_targets(
    kind: RequestKind,
    rows: &[WantedRow],
    files: &[JudgedFile],
    profile: &QualityProfile,
) -> Vec<SearchTarget> {
    let unmet = |season, episode| unit_below_target(files, season, episode, profile);
    match kind {
        RequestKind::Movie => rows
            .iter()
            .find(|w| w.kind == "movie" && unmet(None, None))
            .map(movie_target)
            .into_iter()
            .collect(),
        RequestKind::Show => by_season(rows)
            .into_iter()
            .flat_map(|(season, held)| season_targets(season, &held, unmet))
            .collect(),
    }
}

fn by_season(rows: &[WantedRow]) -> BTreeMap<u32, Vec<&WantedRow>> {
    let mut seasons: BTreeMap<u32, Vec<&WantedRow>> = BTreeMap::new();
    for w in rows {
        if let Some(season) = w.season {
            seasons.entry(season).or_default().push(w);
        }
    }
    seasons
}

fn season_targets(
    season: u32,
    held: &[&WantedRow],
    unmet: impl Fn(Option<u32>, Option<u32>) -> bool,
) -> Vec<SearchTarget> {
    let open: Vec<&WantedRow> = held
        .iter()
        .copied()
        .filter(|w| unmet(w.season, w.episode))
        .collect();
    if held.len() > 1 && open.len() == held.len() {
        return vec![season_target(held[0], season, held)];
    }
    open.into_iter()
        .filter_map(|w| Some(episode_target(w, season, w.episode?)))
        .collect()
}

#[cfg(test)]
mod tests;
