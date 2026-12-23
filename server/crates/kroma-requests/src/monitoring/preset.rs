use std::collections::{BTreeSet, HashSet};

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
    let preset = choice.preset;
    let seasons = distinct_seasons(choice, roster);
    let looked_at = seasons_to_read(choice, &seasons, on_disk);
    let shelf = Shelf {
        on_disk,
        today,
        recent_since: shift_ymd(today, -RECENT_DAYS),
    };
    let kept = roster
        .iter()
        .filter(|e| looked_at.contains(&e.season) && shelf.keeps(preset, e));
    Selection {
        episodes: kept.map(|e| (e.season, e.episode)).collect(),
        monitor_new_seasons: is_open_ended(preset),
        seasons: seasons_to_follow(preset, seasons),
    }
}

struct Shelf<'a> {
    on_disk: &'a HashSet<(u32, u32)>,
    today: &'a str,
    recent_since: Option<String>,
}

impl Shelf<'_> {
    fn keeps(&self, preset: MonitorPreset, episode: &RosterEpisode) -> bool {
        (is_open_ended(preset) && self.awaits(episode)) || self.picks(preset, episode)
    }

    fn picks(&self, preset: MonitorPreset, episode: &RosterEpisode) -> bool {
        match preset {
            MonitorPreset::None | MonitorPreset::Future => false,
            MonitorPreset::Pilot => episode.episode == 1,
            MonitorPreset::Existing => self.holds(episode),
            MonitorPreset::Missing => !self.holds(episode),
            MonitorPreset::Recent => self.aired_lately(episode),
            MonitorPreset::All | MonitorPreset::FirstSeason | MonitorPreset::LatestSeason => true,
        }
    }

    fn awaits(&self, episode: &RosterEpisode) -> bool {
        let air_date = episode.air_date.as_deref();
        air_date.is_none_or(|aired| aired > self.today)
    }

    fn holds(&self, episode: &RosterEpisode) -> bool {
        self.on_disk.contains(&(episode.season, episode.episode))
    }

    fn aired_lately(&self, episode: &RosterEpisode) -> bool {
        self.recent_since.is_some() && episode.air_date >= self.recent_since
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

fn distinct_seasons(choice: Choice, roster: &[RosterEpisode]) -> Vec<u32> {
    let listed = roster.iter().map(|e| e.season).filter(|&s| choice.takes(s));
    BTreeSet::from_iter(listed).into_iter().collect()
}

#[cfg(test)]
mod tests;
