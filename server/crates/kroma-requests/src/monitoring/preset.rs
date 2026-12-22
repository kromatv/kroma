use std::collections::HashSet;

use crate::lifecycle::shift_ymd;
use crate::model::MonitorPreset;

const RECENT_DAYS: i64 = 90;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Choice {
    pub(crate) preset: MonitorPreset,
    pub(crate) specials: bool,
}

impl Choice {
    fn takes(self, season: u32) -> bool {
        self.specials || season != 0
    }
}

/// One episode of a show's TMDB roster.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct RosterEpisode {
    pub(crate) season: u32,
    pub(crate) episode: u32,
    pub(crate) air_date: Option<String>,
}

/// What applying a preset monitors: the episodes, the seasons whose new
/// episodes join later, and whether a new season joins on its own.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Selection {
    pub(crate) episodes: Vec<(u32, u32)>,
    pub(crate) seasons: Vec<u32>,
    pub(crate) monitor_new_seasons: bool,
}

/// The seasons a preset needs the episode list of, out of `seasons`, so a
/// preset that looks at one season fetches one.
pub(crate) fn seasons_to_read(
    choice: Choice,
    seasons: &[u32],
    on_disk: &HashSet<(u32, u32)>,
) -> Vec<u32> {
    let seasons: Vec<u32> = seasons
        .iter()
        .copied()
        .filter(|&s| choice.takes(s))
        .collect();
    match choice.preset {
        MonitorPreset::None => Vec::new(),
        MonitorPreset::Pilot | MonitorPreset::FirstSeason => {
            seasons.into_iter().filter(|&s| s == 1).collect()
        }
        MonitorPreset::LatestSeason => seasons.into_iter().max().into_iter().collect(),
        MonitorPreset::Existing => seasons
            .into_iter()
            .filter(|s| on_disk.iter().any(|(season, _)| season == s))
            .collect(),
        MonitorPreset::All
        | MonitorPreset::Future
        | MonitorPreset::Missing
        | MonitorPreset::Recent => seasons,
    }
}

/// Which episodes of `roster` a preset monitors, `today` being `YYYY-MM-DD`.
pub(crate) fn select(
    choice: Choice,
    roster: &[RosterEpisode],
    on_disk: &HashSet<(u32, u32)>,
    today: &str,
) -> Selection {
    let listed: Vec<&RosterEpisode> = roster.iter().filter(|e| choice.takes(e.season)).collect();
    let seasons = distinct_seasons(&listed);
    let latest = seasons.last().copied();
    let since = shift_ymd(today, -RECENT_DAYS);
    let unaired = |e: &RosterEpisode| e.air_date.as_deref().is_none_or(|aired| aired > today);
    let recent = |e: &RosterEpisode| since.is_some() && e.air_date >= since;
    let held = |e: &RosterEpisode| on_disk.contains(&(e.season, e.episode));
    let keep = |e: &RosterEpisode| match choice.preset {
        MonitorPreset::All => true,
        MonitorPreset::Future => unaired(e),
        MonitorPreset::Missing => unaired(e) || !held(e),
        MonitorPreset::Recent => unaired(e) || recent(e),
        MonitorPreset::Existing => held(e),
        MonitorPreset::FirstSeason => e.season == 1,
        MonitorPreset::LatestSeason => Some(e.season) == latest,
        MonitorPreset::Pilot => (e.season, e.episode) == (1, 1),
        MonitorPreset::None => false,
    };
    let episodes = listed.iter().filter(|e| keep(e));
    Selection {
        episodes: episodes.map(|e| (e.season, e.episode)).collect(),
        monitor_new_seasons: is_open_ended(choice.preset),
        seasons: seasons_to_follow(choice.preset, seasons),
    }
}

fn is_open_ended(preset: MonitorPreset) -> bool {
    matches!(
        preset,
        MonitorPreset::All | MonitorPreset::Future | MonitorPreset::Missing | MonitorPreset::Recent
    )
}

fn seasons_to_follow(preset: MonitorPreset, seasons: Vec<u32>) -> Vec<u32> {
    match preset {
        MonitorPreset::FirstSeason => vec![1],
        MonitorPreset::LatestSeason => seasons.last().copied().into_iter().collect(),
        preset if is_open_ended(preset) => seasons,
        _ => Vec::new(),
    }
}

fn distinct_seasons(roster: &[&RosterEpisode]) -> Vec<u32> {
    let mut seasons: Vec<u32> = roster.iter().map(|e| e.season).collect();
    seasons.sort_unstable();
    seasons.dedup();
    seasons
}

#[cfg(test)]
mod tests;
