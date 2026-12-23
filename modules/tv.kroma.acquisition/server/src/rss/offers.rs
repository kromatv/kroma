use anyhow::Result;
use kroma::host::HostStorage;

use crate::points::indexer::{IndexerRef, Release};
use crate::rules::blocklist;
use crate::search::hits::{link_of, CachedRelease};
use crate::search::interactive::replaces;
use crate::search::standing::{Standing, TitleKey};
use crate::search::verdict::{units_of, verdict_for};
use crate::search::SearchTarget;

/// A release as one indexer's feed lists it.
pub(super) struct Offer<'a> {
    pub(super) release: &'a Release,
    pub(super) indexer: &'a IndexerRef,
}

impl Offer<'_> {
    pub(super) fn is_blocked<S: HostStorage>(
        &self,
        state: &S,
        (kind, tmdb_id): TitleKey,
    ) -> Result<bool> {
        let (name, hash) = (&self.release.title, self.release.info_hash.as_deref());
        Ok(blocklist::for_title(state.store(), kind, tmdb_id)?
            .iter()
            .any(|blocked| blocked.matches(name, hash)))
    }

    /// The release ready to grab, when the title's rules want it over what the
    /// title holds.
    pub(super) fn wanted_by(
        &self,
        standing: &Standing,
        target: &SearchTarget,
    ) -> Option<CachedRelease> {
        let (mut view, judged) = standing.judge().release(self.release, self.indexer, target);
        let judged = judged?;
        let units = units_of(&view, &standing.files);
        let verdict = verdict_for(
            &judged.evaluation,
            &units,
            &standing.files,
            standing.profile,
        );
        let magnet_or_url = link_of(self.release);
        if !verdict.is_wanted() || magnet_or_url.is_empty() {
            return None;
        }
        view.verdict = Some(verdict);
        view.upgrade = replaces(Some(verdict));
        Some(CachedRelease {
            view,
            judged: Some(judged),
            magnet_or_url,
            info_hash: self.release.info_hash.clone(),
            tmdb_id: standing.title.1,
        })
    }
}
