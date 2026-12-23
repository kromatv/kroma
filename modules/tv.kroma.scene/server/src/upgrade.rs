use std::cmp::Ordering;

use serde::{Deserialize, Serialize};

use crate::{Evaluation, QualityProfile};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Reason {
    Quality,
    Formats,
    Revision,
    UpgradesOff,
    CutoffReached,
    LowerQuality,
    NoBetterFormats,
    NotAllowed,
}

/// What grabbing a release would do to what the library holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", content = "reason", rename_all = "camelCase")]
pub enum Verdict {
    Fill,
    Upgrade(Reason),
    Beside(Reason),
    NotBetter(Reason),
}

impl Verdict {
    pub fn is_wanted(self) -> bool {
        !matches!(self, Verdict::NotBetter(_))
    }
}

/// Whether `candidate` improves on `on_disk`, the files one title holds.
pub fn upgrade_verdict(
    candidate: &Evaluation,
    on_disk: &[Evaluation],
    profile: &QualityProfile,
) -> Verdict {
    let Some(best) = best_of(on_disk) else {
        return Verdict::Fill;
    };
    let Some(rank) = candidate.quality_rank else {
        return Verdict::NotBetter(Reason::NotAllowed);
    };
    if !profile.upgrades_allowed {
        return Verdict::NotBetter(Reason::UpgradesOff);
    }
    let held = Held {
        rank: best.quality_rank.unwrap_or(0),
        best,
        score: held_score(on_disk),
        profile,
    };
    match rank.cmp(&held.rank) {
        Ordering::Greater => held.against_better_quality(candidate),
        Ordering::Equal => held.against_same_quality(candidate),
        Ordering::Less => held.against_lower_quality(candidate),
    }
}

struct Held<'a> {
    best: &'a Evaluation,
    rank: u32,
    score: i32,
    profile: &'a QualityProfile,
}

impl Held<'_> {
    fn against_better_quality(&self, candidate: &Evaluation) -> Verdict {
        if self.rank < self.profile.cutoff_rank() {
            Verdict::Upgrade(Reason::Quality)
        } else if self.gains_formats(candidate, self.best.format_score) {
            Verdict::Upgrade(Reason::Formats)
        } else {
            Verdict::NotBetter(Reason::CutoffReached)
        }
    }

    fn against_same_quality(&self, candidate: &Evaluation) -> Verdict {
        if self.gains_formats(candidate, self.best.format_score) {
            Verdict::Upgrade(Reason::Formats)
        } else if self.is_revised_by(candidate) {
            Verdict::Upgrade(Reason::Revision)
        } else {
            Verdict::NotBetter(Reason::NoBetterFormats)
        }
    }

    fn against_lower_quality(&self, candidate: &Evaluation) -> Verdict {
        if self.profile.add_beside && self.gains_formats(candidate, self.score) {
            Verdict::Beside(Reason::Formats)
        } else {
            Verdict::NotBetter(Reason::LowerQuality)
        }
    }

    fn gains_formats(&self, candidate: &Evaluation, over: i32) -> bool {
        let increment = self.profile.min_upgrade_increment.max(1);
        self.score < self.profile.upgrade_until_score && candidate.format_score >= over + increment
    }

    fn is_revised_by(&self, candidate: &Evaluation) -> bool {
        candidate.revision > self.best.revision && candidate.format_score >= self.best.format_score
    }
}

/// True when a title on disk could still be upgraded under `profile`: its best
/// file is below the cutoff, or no file reaches the upgrade-until score.
pub fn cutoff_unmet(on_disk: &[Evaluation], profile: &QualityProfile) -> bool {
    let Some(best) = best_of(on_disk) else {
        return false;
    };
    profile.upgrades_allowed
        && (best.quality_rank.unwrap_or(0) < profile.cutoff_rank()
            || held_score(on_disk) < profile.upgrade_until_score)
}

fn best_of(on_disk: &[Evaluation]) -> Option<&Evaluation> {
    on_disk.iter().max_by_key(|evaluation| {
        (
            evaluation.quality_rank.unwrap_or(0),
            evaluation.format_score,
            evaluation.revision,
        )
    })
}

fn held_score(on_disk: &[Evaluation]) -> i32 {
    on_disk
        .iter()
        .map(|evaluation| evaluation.format_score)
        .max()
        .unwrap_or(i32::MIN)
}
