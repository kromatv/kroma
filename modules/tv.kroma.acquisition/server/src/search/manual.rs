//! The free-text manual indexer search: no request, no ledger, no target to
//! score against. The admin types what they want, picks a row, and grabs it
//! through the manual-add flow.

use std::cmp::Reverse;
use std::collections::HashSet;

use crate::points::indexer::Query;
use anyhow::{anyhow, Result};
use kroma::host::HostStorage;

use crate::dtos::{ManualReleaseView, ManualSearchBody, ManualSearchView};

// A show search must reach the tracker's TV categories (Torznab `t=tvsearch`),
// which only happens if the query carries a season: a bare `Query::Movie` for
// "Breaking Bad S03E04" searches the movie categories and finds nothing.
fn query_for(body: &ManualSearchBody, text: &str) -> Query {
    let title = text.to_string();
    let Some(season) = body.season else {
        return Query::Movie {
            tmdb_id: None,
            imdb_id: None,
            title,
            year: None,
        };
    };
    // No episode typed means the whole season, whatever `kind` says: both
    // shapes reach the tracker's TV categories, and substituting episode 1
    // would search for one episode under a hint promising the season.
    match body.episode {
        Some(episode) => Query::Episode {
            tmdb_id: None,
            title,
            season,
            episode,
        },
        None => Query::Season {
            tmdb_id: None,
            title,
            season,
        },
    }
}

/// Free-text manual search across every enabled indexer: parse each result for
/// quality/episode hints and sort best-first, with no accept/reject scoring
/// since there's no specific target.
pub fn manual_search<S: HostStorage>(
    state: &S,
    body: &ManualSearchBody,
) -> Result<ManualSearchView> {
    let q = body.query.trim();
    if q.is_empty() {
        return Ok(ManualSearchView {
            releases: Vec::new(),
            indexers: Vec::new(),
        });
    }
    let indexers = crate::peers::indexers::enabled(state)?;
    if indexers.is_empty() {
        return Err(anyhow!(
            "no enabled indexer; add one under Admin > Indexeurs"
        ));
    }

    let query = query_for(body, q);
    let (found, reports) =
        crate::search::sweep::sweep_queries(state, &indexers, &[&query], |indexer, _, release| {
            to_view(&release, &indexer.id, &indexer.name)
        });

    Ok(ManualSearchView {
        releases: best_seeded(found),
        indexers: reports,
    })
}

fn best_seeded(found: Vec<ManualReleaseView>) -> Vec<ManualReleaseView> {
    let mut seen: HashSet<(String, String)> = HashSet::new();
    let mut releases: Vec<ManualReleaseView> = found
        .into_iter()
        .filter(|r| seen.insert((r.indexer_id.clone(), r.guid.clone())))
        .collect();
    releases.sort_by_key(|r| Reverse((r.seeders.unwrap_or(0), r.size_bytes.unwrap_or(0))));
    releases.truncate(150);
    releases
}

fn to_view(
    r: &crate::points::indexer::Release,
    indexer_id: &str,
    indexer_name: &str,
) -> ManualReleaseView {
    let p = kroma_scene::parse_release_name(&r.title);
    ManualReleaseView {
        title: r.title.clone(),
        guid: r.guid.clone(),
        protocol: r.protocol.clone(),
        indexer_id: indexer_id.to_string(),
        indexer_name: indexer_name.to_string(),
        download_url: r.magnet.clone().or_else(|| r.link.clone()),
        size_bytes: r.size_bytes,
        seeders: r.seeders,
        leechers: r.leechers,
        published_at: r.published_at.clone(),
        resolution: p.resolution.map(|res| format!("{res:?}").replace('R', "")),
        codec: p.codec.map(|c| format!("{c:?}")),
        source: p.source.map(|s| format!("{s:?}")),
        parsed_title: p.title,
        year: p.year,
        season: p.season,
        episode: p.episode,
        full_season: p.full_season,
        details_url: r.details_url.clone(),
    }
}

#[cfg(test)]
mod tests;
