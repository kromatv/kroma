//! The best release one target can be filled from, as the automatic passes
//! pick it: asked of every indexer, judged by the title's rules, and kept only
//! when the caller wants what grabbing it would do.

use std::collections::HashSet;

use crate::dtos::ScoredReleaseView;
use crate::points::indexer::IndexerRef;
use crate::rules::blocklist::Blocked;
use crate::rules::files::JudgedFile;
use crate::search::hits::{link_of, CachedRelease};
use kroma::db::WantedRow;
use kroma::host::HostStorage;
use kroma_scene::{Judged, Verdict};

use crate::search::judge::Judge;
use crate::search::targets::SearchTarget;
use crate::search::verdict::{units_of, verdict_for};

/// What a target's sweep came to.
#[derive(Default)]
pub struct Outcome {
    pub best: Option<CachedRelease>,
    pub seen: usize,
    pub top_reject: Option<String>,
}

/// What one sweep is aimed at, what it is allowed to grab, and what the title
/// already holds.
pub struct Aim<'a> {
    pub target: &'a SearchTarget,
    pub judge: &'a Judge<'a>,
    pub tmdb_id: u64,
    pub files: &'a [JudgedFile],
    pub blocked: &'a [Blocked],
    pub accept: Accept<'a>,
    pub held: &'a [String],
}

/// What a sweep grabs: a verdict it wants, of a release that covers no row a
/// download already answers for.
#[derive(Clone, Copy)]
pub struct Accept<'a> {
    verdict: fn(Verdict) -> bool,
    wanted: &'a [WantedRow],
    covered: &'a HashSet<String>,
}

impl<'a> Accept<'a> {
    pub fn unless_covered(
        verdict: fn(Verdict) -> bool,
        wanted: &'a [WantedRow],
        covered: &'a HashSet<String>,
    ) -> Self {
        Self {
            verdict,
            wanted,
            covered,
        }
    }

    fn takes(&self, verdict: Verdict, view: &ScoredReleaseView) -> bool {
        (self.verdict)(verdict)
            && !super::wanted_ids_for(self.wanted, view)
                .iter()
                .any(|id| self.covered.contains(id))
    }
}

pub(crate) fn in_flight(wanted: &[WantedRow]) -> HashSet<String> {
    wanted
        .iter()
        .filter(|w| w.status == "grabbed")
        .map(|w| w.id.clone())
        .collect()
}

pub fn best_release<S: HostStorage>(
    state: &S,
    indexers: &[IndexerRef],
    aim: &Aim,
    errors: &mut Vec<String>,
) -> Outcome {
    let mut out = Outcome::default();
    for indexer in indexers {
        let found = match crate::search_indexer(state, indexer, &aim.target.query) {
            Ok(f) => f,
            Err(e) => {
                errors.push(format!("{}: {e:#}", indexer.name));
                continue;
            }
        };
        out.seen += found.len();
        for release in found {
            consider(aim, &release, indexer, &mut out);
        }
    }
    out
}

fn blocked(aim: &Aim, release: &crate::points::indexer::Release) -> bool {
    aim.blocked
        .iter()
        .any(|b| b.matches(&release.title, release.info_hash.as_deref()))
}

fn consider(
    aim: &Aim,
    release: &crate::points::indexer::Release,
    indexer: &IndexerRef,
    out: &mut Outcome,
) {
    let (mut view, judged) = aim.judge.release(release, indexer, aim.target);
    let Some(judged) = judged else {
        if out.top_reject.is_none() {
            out.top_reject = view.rejected;
        }
        return;
    };
    if blocked(aim, release) || aim.held.contains(&release.protocol) {
        return;
    }
    let Some(verdict) = aim.verdict_on(&view, &judged) else {
        return;
    };
    if link_of(release).is_empty() || !out.is_beaten_by(&judged) {
        return;
    }
    view.verdict = Some(verdict);
    view.upgrade = crate::search::interactive::replaces(Some(verdict));
    out.best = Some(CachedRelease::of(
        release,
        aim.tmdb_id,
        (view, Some(judged)),
    ));
}

impl Aim<'_> {
    fn verdict_on(&self, view: &ScoredReleaseView, judged: &Judged) -> Option<Verdict> {
        let verdict = verdict_for(
            &judged.evaluation,
            &units_of(view, self.files),
            self.files,
            self.judge.profile(),
        );
        self.accept.takes(verdict, view).then_some(verdict)
    }
}

impl Outcome {
    fn is_beaten_by(&self, judged: &Judged) -> bool {
        self.best
            .as_ref()
            .and_then(|best| best.judged.as_ref())
            .is_none_or(|held| kroma_scene::rank(judged, held).is_gt())
    }
}

#[cfg(test)]
#[path = "test_world.rs"]
pub(crate) mod test_world;

#[cfg(test)]
mod tests;
