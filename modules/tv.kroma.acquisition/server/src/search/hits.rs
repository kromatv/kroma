//! What one sweep found, judged: every target asked of an indexer, duplicates
//! dropped, and each release judged by the title's rules or rejected with the
//! rule that fired.

use std::collections::HashMap;

use kroma::host::HostStorage;
use kroma_scene::Judged;

use crate::dtos::{IndexerReport, ScoredReleaseView};
use crate::points::indexer::{IndexerRef, Query, Release};
use crate::search::judge::Judge;
use crate::search::sweep::sweep_queries;
use crate::search::targets::SearchTarget;

/// A judged release and the link a grab of it can use.
#[derive(Clone)]
pub struct CachedRelease {
    pub view: ScoredReleaseView,
    pub judged: Option<Judged>,
    pub magnet_or_url: String,
    pub info_hash: Option<String>,
    pub tmdb_id: u64,
}

/// The link a release is downloaded by, a magnet before a file; empty when it
/// carries neither.
pub(crate) fn link_of(release: &Release) -> String {
    release
        .magnet
        .clone()
        .or_else(|| release.link.clone())
        .unwrap_or_default()
}

struct Hit {
    indexer_id: String,
    target: usize,
    release: Release,
}

fn scored_hits(
    hits: Vec<Hit>,
    indexers: &[IndexerRef],
    targets: &[SearchTarget],
    judge: &Judge,
    tmdb_id: u64,
) -> Vec<CachedRelease> {
    let by_id: HashMap<&str, &IndexerRef> = indexers.iter().map(|i| (i.id.as_str(), i)).collect();
    let mut seen: HashMap<(String, String), usize> = HashMap::new();
    let mut cached: Vec<CachedRelease> = Vec::new();
    for hit in hits {
        let Some(indexer) = by_id.get(hit.indexer_id.as_str()) else {
            continue;
        };
        let (view, judged) = judge.release(&hit.release, indexer, &targets[hit.target]);
        let key = (hit.indexer_id.clone(), hit.release.guid.clone());
        if let Some(&at) = seen.get(&key) {
            cached[at].judge_again(view, judged);
            continue;
        }
        seen.insert(key, cached.len());
        cached.push(CachedRelease::of(&hit.release, tmdb_id, (view, judged)));
    }
    cached
}

impl CachedRelease {
    pub(super) fn of(
        release: &Release,
        tmdb_id: u64,
        (view, judged): (ScoredReleaseView, Option<Judged>),
    ) -> Self {
        CachedRelease {
            view,
            judged,
            magnet_or_url: link_of(release),
            info_hash: release.info_hash.clone(),
            tmdb_id,
        }
    }

    fn judge_again(&mut self, view: ScoredReleaseView, judged: Option<Judged>) {
        let better = judged.is_some() || (misfit(&self.view) && !misfit(&view));
        if self.judged.is_none() && better {
            self.view = view;
            self.judged = judged;
        }
    }
}

fn misfit(view: &ScoredReleaseView) -> bool {
    view.rejected.as_deref().is_some_and(|why| why.starts_with("wrong-"))
}

pub(crate) fn collect_search_hits<S: HostStorage>(
    state: &S,
    indexers: &[IndexerRef],
    targets: &[SearchTarget],
    judge: &Judge,
    tmdb_id: u64,
) -> (Vec<CachedRelease>, Vec<IndexerReport>) {
    let queries: Vec<&Query> = targets.iter().map(|target| &target.query).collect();
    let (hits, reports) = sweep_queries(state, indexers, &queries, |indexer, target, release| Hit {
        indexer_id: indexer.id.clone(),
        target,
        release,
    });
    (
        scored_hits(hits, indexers, targets, judge, tmdb_id),
        reports,
    )
}

#[cfg(test)]
mod tests;
