//! A release judged by the title's rules, and what grabbing it would do to
//! the files the title already holds.

use kroma_scene::{
    Candidate, Facts, Judged, Language, ParsedRelease, QualityProfile, Query, Rules, Target, judge,
};

use crate::dtos::{FormatScoreView, RefusalView, ScoredReleaseView};
use crate::points::indexer::{IndexerRef, Release};
use crate::release_flags::flags_of;
use crate::rules::files::{JudgedFile, title_runtime};
use crate::search::same_title::same_title;
use crate::search::targets::SearchTarget;

/// What every release of one search is judged under.
#[derive(Clone, Copy)]
pub struct Judge<'a> {
    pub rules: Rules<'a>,
    pub original: Option<&'a Language>,
    pub runtime_minutes: Option<u32>,
}

impl<'a> Judge<'a> {
    /// The rules as they judge one title, taking the runtime a per-minute size
    /// limit needs from the files it already holds. A title that holds none
    /// leaves it unknown, and the sizes table's own runtime stands in.
    pub fn for_title(
        rules: Rules<'a>,
        original: Option<&'a Language>,
        files: &[JudgedFile],
    ) -> Self {
        Self {
            rules,
            original,
            runtime_minutes: title_runtime(files),
        }
    }

    pub fn profile(&self) -> &QualityProfile {
        self.rules.profile
    }

    /// The release as the rules see it, refused with the rule that fired or
    /// ranked with what ranks it.
    pub fn release(
        &self,
        release: &Release,
        indexer: &IndexerRef,
        st: &SearchTarget,
    ) -> (ScoredReleaseView, Option<Judged>) {
        let parsed = kroma_scene::parse_release_name(&release.title);
        let flags = flags_of(release.download_volume_factor, release.upload_volume_factor);
        let facts = Facts::from_release(&release.title, &parsed, release.size_bytes)
            .with_flags(flags.iter().copied().map(kroma_scene::IndexerFlag::from));
        let candidate = Candidate {
            size_bytes: release.size_bytes,
            seeders: release.seeders,
            indexer_priority: indexer.priority,
            protocol: &release.protocol,
        };
        let query = Query {
            target: st.target,
            runtime_minutes: self.runtime_minutes,
            original: self.original,
        };
        let outcome = same_title(release, &parsed, &st.query)
            .and_then(|()| judge(&parsed, &facts, &candidate, &query, &self.rules));
        let mut view = offered(release, indexer, st);
        view.quality = Some(facts.quality().id().to_string());
        view.flags = flags;
        view.episodes = spanned(st, &parsed);
        note_outcome(&mut view, &outcome);
        (view, outcome.ok())
    }
}

fn spanned(st: &SearchTarget, parsed: &ParsedRelease) -> Option<Vec<u32>> {
    match (st.target, parsed.season, parsed.episode, parsed.episode_end) {
        (Target::Episode { season, episode }, Some(s), Some(first), Some(last))
            if s == season && (first..=last).contains(&episode) =>
        {
            Some((first..=last).collect())
        }
        _ => st.episodes.clone(),
    }
}

fn offered(release: &Release, indexer: &IndexerRef, st: &SearchTarget) -> ScoredReleaseView {
    ScoredReleaseView {
        title: release.title.clone(),
        guid: release.guid.clone(),
        protocol: release.protocol.clone(),
        indexer_id: indexer.id.clone(),
        indexer_name: indexer.name.clone(),
        size_bytes: release.size_bytes,
        seeders: release.seeders,
        leechers: release.leechers,
        published_at: release.published_at.clone(),
        target: st.kind.to_string(),
        season: st.season,
        episodes: None,
        score: None,
        breakdown: Vec::new(),
        rejected: None,
        refusal: None,
        grabbable: has_link(release),
        upgrade: false,
        details_url: release.details_url.clone(),
        quality: None,
        formats: Vec::new(),
        flags: Vec::new(),
        verdict: None,
    }
}

fn has_link(release: &Release) -> bool {
    release.magnet.is_some() || release.link.is_some() || release.details_url.is_some()
}

fn note_outcome(view: &mut ScoredReleaseView, outcome: &Result<Judged, kroma_scene::Reject>) {
    match outcome {
        Ok(judged) => {
            view.score = Some(judged.score());
            view.breakdown = judged.breakdown.iter().map(Into::into).collect();
            view.formats = judged.evaluation.formats.iter().map(format_view).collect();
        }
        Err(refused) => {
            view.rejected = Some(format!("{}: {}", refused.rule, refused.note));
            view.refusal = Some(RefusalView::from(refused));
        }
    }
}

fn format_view(matched: &kroma_scene::MatchedFormat) -> FormatScoreView {
    FormatScoreView {
        name: matched.name.clone(),
        score: matched.score,
    }
}

#[cfg(test)]
mod tests;
