//! Interactive search for one request or one title: sweep every enabled
//! indexer over the scope, judge everything by the title's rules and against
//! what it holds, and remember the results so a grab can reuse a magnet
//! without a re-sweep.

use std::cmp::Ordering;

use anyhow::{anyhow, Result};
use kroma::primitives::now_ms;
use kroma_module_sdk::requests::lifecycle::today_ymd;
use kroma::host::HostStorage;

use crate::dtos::{IndexerReport, InteractiveSearchView, ScoredReleaseView};
use crate::points::indexer::IndexerRef;
use crate::rules::blocklist::{self, Blocked};
use crate::rules::files::JudgedFile;
use crate::search::hits::{collect_search_hits, CachedRelease};
use crate::search::remembered::remember;
use crate::search::standing::{Standing, TitleKey};
use crate::search::subject::{resolve, Subject};
use crate::search::targets::{targets_for_scope, SearchScope, SearchTarget};
use crate::search::verdict::{units_of, verdict_for};

mod grab;

pub use grab::{grab_cached, replaces};

const BLOCKLIST: &str = "blocklist";
const MAX_SHOWN: usize = 150;

/// Interactive search for `subject` over `scope`: sweep every enabled indexer
/// and return everything, judged or rejected-with-reason, best first.
/// Synchronous and network-heavy: call from a blocking context only.
pub fn interactive_search<S: HostStorage>(
    state: &S,
    subject: &Subject,
    scope: SearchScope,
) -> Result<InteractiveSearchView> {
    let resolved = resolve(state, subject, scope)?;
    let indexers = crate::peers::indexers::enabled(state)?;
    if indexers.is_empty() {
        return Err(anyhow!(
            "no enabled indexer; add one under Admin > Indexeurs"
        ));
    }
    let sweep = Sweep {
        key: subject.cache_key(scope),
        targets: targets_for_scope(resolved.kind, &resolved.searched, &today_ymd(), scope),
        title: (resolved.kind, resolved.tmdb_id),
        indexers,
    };
    if sweep.targets.is_empty() {
        return Ok(InteractiveSearchView {
            releases: Vec::new(),
            indexers: crate::search::sweep::unasked(&sweep.indexers),
        });
    }
    sweep.run(state, &resolved.title)
}

struct Sweep {
    key: String,
    title: TitleKey,
    targets: Vec<SearchTarget>,
    indexers: Vec<IndexerRef>,
}

impl Sweep {
    fn run<S: HostStorage>(&self, state: &S, name: &str) -> Result<InteractiveSearchView> {
        tracing::info!(
            subject = %self.key,
            title = %name,
            targets = self.targets.len(),
            indexers = self.indexers.len(),
            "interactive search starting",
        );
        let (cached, indexers) = self.judged_hits(state)?;
        let releases: Vec<ScoredReleaseView> = cached.iter().map(|c| c.view.clone()).collect();
        tracing::info!(
            subject = %self.key,
            total = releases.len(),
            accepted = releases.iter().filter(|r| r.score.is_some()).count(),
            "interactive search done",
        );
        if let Err(e) = remember(state.store(), &self.key, &cached, now_ms()) {
            tracing::warn!(error = %format!("{e:#}"), "could not keep the search for its grab");
        }
        Ok(InteractiveSearchView { releases, indexers })
    }

    fn judged_hits<S: HostStorage>(
        &self,
        state: &S,
    ) -> Result<(Vec<CachedRelease>, Vec<IndexerReport>)> {
        let (kind, tmdb_id) = self.title;
        let book = crate::rules::load(state)?;
        let standing = book.standing(state, self.title)?;
        let judge = standing.judge();
        let (mut cached, reports) =
            collect_search_hits(state, &self.indexers, &self.targets, &judge, tmdb_id);
        let blocked = blocklist::for_title(state.store(), kind, tmdb_id)?;
        for c in &mut cached {
            settle(c, &standing, &blocked);
        }
        cached.sort_by(best_first);
        cached.truncate(MAX_SHOWN);
        Ok((cached, reports))
    }
}

fn settle(c: &mut CachedRelease, standing: &Standing, blocked: &[Blocked]) {
    let failed_before = blocked
        .iter()
        .any(|b| b.matches(&c.view.title, c.info_hash.as_deref()));
    if failed_before {
        refuse(c, "an earlier grab of this release failed");
    } else {
        settle_verdict(c, &standing.files, standing.profile);
    }
}

fn settle_verdict(c: &mut CachedRelease, files: &[JudgedFile], profile: &kroma_scene::QualityProfile) {
    let Some(judged) = &c.judged else {
        return;
    };
    let units = units_of(&c.view, files);
    let verdict = verdict_for(&judged.evaluation, &units, files, profile);
    c.view.verdict = Some(verdict);
    c.view.upgrade = replaces(Some(verdict));
}

fn refuse(c: &mut CachedRelease, why: &str) {
    c.judged = None;
    c.view.score = None;
    c.view.breakdown.clear();
    c.view.rejected = Some(format!("{BLOCKLIST}: {why}"));
    c.view.refusal = Some(crate::dtos::RefusalView::of(BLOCKLIST));
}

/// Accepted releases first, by the rules' ranking; refused ones after.
pub(crate) fn best_first(a: &CachedRelease, b: &CachedRelease) -> Ordering {
    match (&a.judged, &b.judged) {
        (Some(x), Some(y)) => kroma_scene::rank(y, x),
        (Some(_), None) => Ordering::Less,
        (None, Some(_)) => Ordering::Greater,
        (None, None) => Ordering::Equal,
    }
}

#[cfg(test)]
mod tests;
