//! What a search is aimed at: the scope the caller asked for, and the targets
//! it selects out of the request (see the `build` submodule for the targets
//! themselves).

use kroma::db::WantedRow;
use kroma::domain::RequestKind;
use serde::{Deserialize, Serialize};

mod build;

use build::{aired_episodes, season_rows, still_airing};
pub(crate) use build::{episode_target, movie_target, season_target};
pub use build::{targets_for_wanted, wanted_ids_by, SearchTarget};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum SearchScope {
    #[default]
    All,
    Movie,
    #[serde(rename_all = "camelCase")]
    Season {
        season: u32,
    },
    #[serde(rename_all = "camelCase")]
    Episode {
        season: u32,
        episode: u32,
    },
}

impl SearchScope {
    /// Whether this scope is one the request's kind can actually be searched
    /// under. `All` fits both; the rest name a movie or a show and nothing else.
    pub fn fits(&self, kind: RequestKind) -> bool {
        match self {
            SearchScope::All => true,
            SearchScope::Movie => kind == RequestKind::Movie,
            SearchScope::Season { .. } | SearchScope::Episode { .. } => kind == RequestKind::Show,
        }
    }

    /// The season this scope names, if it names one.
    pub fn season(&self) -> Option<u32> {
        match self {
            SearchScope::Season { season } | SearchScope::Episode { season, .. } => Some(*season),
            SearchScope::All | SearchScope::Movie => None,
        }
    }

    /// Stable key for the per-request result cache.
    pub fn cache_key(&self) -> String {
        match self {
            SearchScope::All => "all".into(),
            SearchScope::Movie => "movie".into(),
            SearchScope::Season { season } => format!("s{season}"),
            SearchScope::Episode { season, episode } => format!("s{season}e{episode}"),
        }
    }
}

/// The targets for a request, narrowed to what the caller asked for. `today`
/// gates unaired episodes out of every scope: they are on no indexer, whoever
/// asked.
pub fn targets_for_scope(
    kind: RequestKind,
    wanted: &[WantedRow],
    today: &str,
    scope: SearchScope,
) -> Vec<SearchTarget> {
    // A scope that does not belong to the request's kind searches nothing: a
    // `movie` scope on a show would otherwise take an episode row as its sample
    // and file the result into the movie library with an empty ledger.
    if !scope.fits(kind) {
        return Vec::new();
    }
    match scope {
        SearchScope::All => targets_for_wanted(kind, wanted, today),
        SearchScope::Movie => wanted
            .iter()
            .find(|w| w.kind == "movie")
            .map(movie_target)
            .into_iter()
            .collect(),
        SearchScope::Season { season } => targets_for_season(wanted, season, today),
        SearchScope::Episode { season, episode } => wanted
            .iter()
            .find(|w| w.season == Some(season))
            .map(|sample| vec![episode_target(sample, season, episode)])
            .unwrap_or_default(),
    }
}

fn targets_for_season(wanted: &[WantedRow], season: u32, today: &str) -> Vec<SearchTarget> {
    let rows = season_rows(wanted, season);
    let Some(sample) = rows.first().copied() else {
        return Vec::new();
    };
    // The scope is the admin's call, the air dates are not: an unaired episode
    // is on no indexer, and no pack exists mid-airing. Without this a 24-episode
    // season narrows into 25 serial round trips, more than the whole-request
    // sweep it was meant to be cheaper than.
    let mut out = Vec::new();
    if !still_airing(&rows, today) {
        out.push(season_target(sample, season, &rows));
    }
    out.extend(
        aired_episodes(&rows, today)
            .into_iter()
            .map(|episode| episode_target(sample, season, episode)),
    );
    out
}

#[cfg(test)]
mod tests;
