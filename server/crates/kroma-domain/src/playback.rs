//! Playback progress types: a saved position and a "continue watching" entry,
//! and the rule that turns a position into "watched".

use serde::{Deserialize, Serialize};

use crate::media::MediaItem;

/// The played threshold applied when a title carries no credits marker, as a
/// percentage of its runtime. Plex, Jellyfin and Kodi all default to 90.
pub const DEFAULT_PLAYED_PERCENT: i64 = 90;

/// The share of a runtime, as a percentage, a position must reach before it
/// resumes: short of it the title starts over and stays off "Continue
/// watching". Jellyfin defaults to 5.
pub const DEFAULT_RESUME_PERCENT: i64 = 5;

/// The two ends of a resumable position, each a percentage of the runtime: past
/// `resume_percent` a title picks up where it was left, past `played_percent`
/// (or its credits) it counts as watched.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WatchThresholds {
    pub resume_percent: i64,
    pub played_percent: i64,
}

impl Default for WatchThresholds {
    fn default() -> Self {
        Self {
            resume_percent: DEFAULT_RESUME_PERCENT,
            played_percent: DEFAULT_PLAYED_PERCENT,
        }
    }
}

/// Whether `position_ms` finished a title: its credits have started, or the
/// played threshold of its runtime is crossed. Without a duration only the
/// credits marker can answer.
pub fn finished(
    position_ms: i64,
    duration_ms: Option<i64>,
    credits_start_ms: Option<i64>,
    played_percent: i64,
) -> bool {
    if credits_start_ms.is_some_and(|c| position_ms >= c) {
        return true;
    }
    match duration_ms {
        Some(d) if d > 0 => position_ms * 100 >= d * played_percent,
        _ => false,
    }
}

/// One row of a user's playback progress.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProgressEntry {
    #[serde(rename = "itemId")]
    pub item_id: String,
    #[serde(rename = "positionMs")]
    pub position_ms: i64,
    #[serde(rename = "durationMs")]
    pub duration_ms: Option<i64>,
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
    #[serde(default)]
    pub resumable: bool,
}

/// A "continue watching" entry: the resumable item plus where to resume from.
#[derive(Debug, Clone, Serialize)]
pub struct ContinueItem {
    pub item: MediaItem,
    #[serde(rename = "positionMs")]
    pub position_ms: i64,
    #[serde(rename = "durationMs")]
    pub duration_ms: Option<i64>,
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

/// The episode to play to continue a show (`GET /api/shows/:id/up-next`): the
/// episode plus whether it has a saved resume position (drives the "Reprendre"
/// vs "Lecture" button label).
#[derive(Debug, Clone, Serialize)]
pub struct UpNext {
    pub item: MediaItem,
    pub resume: bool,
}

/// What a viewer said of a movie or a show by hand. On the wire it reads
/// `"not-for-me"`, `"like"` or `"love"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Reaction {
    NotForMe,
    Like,
    Love,
}

impl Reaction {
    /// The number the database keeps: `-1`, `1` or `2`.
    pub fn score(self) -> i64 {
        match self {
            Reaction::NotForMe => -1,
            Reaction::Like => 1,
            Reaction::Love => 2,
        }
    }

    /// The reaction a stored score stands for, `None` for any other number.
    pub fn from_score(score: i64) -> Option<Self> {
        match score {
            -1 => Some(Reaction::NotForMe),
            1 => Some(Reaction::Like),
            2 => Some(Reaction::Love),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TWO_HOURS: i64 = 7_200_000;

    #[test]
    fn a_reaction_reads_back_from_the_score_it_is_stored_as() {
        for reaction in [Reaction::NotForMe, Reaction::Like, Reaction::Love] {
            assert_eq!(Reaction::from_score(reaction.score()), Some(reaction));
        }
        assert_eq!(Reaction::from_score(0), None);
    }

    #[test]
    fn a_reaction_is_spelled_in_kebab_case_on_the_wire() {
        assert_eq!(serde_json::to_string(&Reaction::NotForMe).unwrap(), "\"not-for-me\"");
        assert_eq!(serde_json::from_str::<Reaction>("\"love\"").unwrap(), Reaction::Love);
    }

    #[test]
    fn crossing_the_played_threshold_finishes_a_title_without_a_marker() {
        assert!(finished(6_480_000, Some(TWO_HOURS), None, 90));
        assert!(!finished(6_479_999, Some(TWO_HOURS), None, 90));
    }

    #[test]
    fn reaching_the_credits_finishes_a_title_below_the_threshold() {
        let credits = Some(6_000_000);

        assert!(finished(6_000_000, Some(TWO_HOURS), credits, 90));
        assert!(!finished(5_999_999, Some(TWO_HOURS), credits, 90));
    }

    #[test]
    fn the_threshold_still_applies_when_the_credits_marker_sits_later() {
        assert!(finished(6_500_000, Some(TWO_HOURS), Some(7_000_000), 90));
    }

    #[test]
    fn an_unknown_duration_leaves_only_the_marker_to_answer() {
        assert!(!finished(6_500_000, None, None, 90));
        assert!(!finished(6_500_000, Some(0), None, 90));
        assert!(finished(1, Some(1), None, 90));
        assert!(finished(6_500_000, None, Some(6_000_000), 90));
    }
}
