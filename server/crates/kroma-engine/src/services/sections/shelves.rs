//! The rows that list facts rather than recommend: what arrived, what gained
//! episodes, what the household is watching, what the viewer saved or loved.

use std::collections::HashMap;

use crate::db;
use crate::model::{Arrival, Layout};
use crate::services::reco::rank::quality;
use crate::services::reco::{taste, Title};

use super::board::{Board, Draft, FETCH, MIN_ITEMS};
use super::world;
use kroma_primitives::iso8601_of_secs;

const DAY: i64 = 86_400;
const NEW_EPISODES_FOR_DAYS: i64 = 21;
const TOP: usize = 10;
const MIN_SHOWS: usize = 3;
const MIN_RANKED: usize = 3;
const MIN_SAVED: usize = 2;
const LOVED: f32 = 0.9;
const AGAIN_AFTER_DAYS: i64 = 120;

const RECENT_MOVIES: &str = "recent";
const RECENT_SHOWS: &str = "recent-shows";
const NEW_EPISODES: &str = "new-episodes";
const TRENDING: &str = "trending";
const MY_LIST: &str = "my-list";
const WATCH_AGAIN: &str = "watch-again";

/// Whether the row `id` lists facts, whatever the viewer watched and whatever
/// the rows around it hold.
pub(super) fn lists_facts(id: &str) -> bool {
    [RECENT_MOVIES, RECENT_SHOWS, NEW_EPISODES, TRENDING, MY_LIST, WATCH_AGAIN].contains(&id)
}

/// Whether the row `id` would still hold a title of its own that the viewer
/// has just watched some of, or `finished`.
pub(super) fn still_shows(id: &str, finished: bool) -> bool {
    match id {
        MY_LIST => !finished,
        WATCH_AGAIN => false,
        _ => lists_facts(id),
    }
}

/// What a row of the newest titles lists, `true` for the shows. `None` for any
/// other row.
pub(super) fn newest(id: &str) -> Option<bool> {
    match id {
        RECENT_MOVIES => Some(false),
        RECENT_SHOWS => Some(true),
        _ => None,
    }
}

fn arrival(show: &db::FreshShow) -> Arrival {
    Arrival {
        season: show.season,
        episode: show.episode,
        count: show.fresh,
        at: iso8601_of_secs(show.last_at),
    }
}

impl<'a> Board<'a> {
    /// The newest films, or shows, of the library at the moment the board
    /// stands at, the latest first.
    pub(super) fn newest_then(&self, show: bool) -> Vec<String> {
        let mut held: Vec<&'a Title> = self
            .catalog
            .titles
            .iter()
            .filter(|title| title.facts.show == show && title.facts.added_at <= self.viewer.now)
            .collect();
        held.sort_by_key(|title| std::cmp::Reverse(title.facts.added_at));
        Self::ids(held, FETCH)
    }

    pub(super) fn recent_movies(&self) -> Option<Draft> {
        let ids = db::recently_added_ids(self.pool, FETCH).unwrap_or_default();
        Some(Draft::rail(RECENT_MOVIES, self.t("content.recentMovies", &[]), ids).drawn(Layout::Dense))
    }

    pub(super) fn recent_shows(&self) -> Option<Draft> {
        let ids = db::recently_added_show_ids(self.pool, FETCH).unwrap_or_default();
        Some(
            Draft::rail(RECENT_SHOWS, self.t("content.recentShows", &[]), ids).at_least(MIN_SHOWS),
        )
    }

    /// Shows already in the library that gained episodes lately, the ones the
    /// viewer follows first, each saying what is new in it.
    pub(super) fn new_episodes(&self) -> Option<Draft> {
        let since = self.viewer.now - NEW_EPISODES_FOR_DAYS * DAY;
        let mut fed: Vec<db::FreshShow> = db::fresh_shows(self.pool, since, FETCH)
            .unwrap_or_default()
            .into_iter()
            .filter(|show| show.first_at < since)
            .collect();
        let followed = |show: &db::FreshShow| {
            self.viewer
                .history
                .get(&show.show_id)
                .is_some_and(|e| e.started > 0 || e.listed)
        };
        fed.sort_by_key(|show| (!followed(show), std::cmp::Reverse(show.last_at)));
        let notes: HashMap<String, String> = fed
            .iter()
            .map(|show| (show.show_id.clone(), self.what_is_new(show)))
            .collect();
        let arrivals = fed.iter().map(|show| (show.show_id.clone(), arrival(show))).collect();
        let ids = fed.into_iter().map(|show| show.show_id).collect();
        Some(Draft {
            notes,
            arrivals,
            ..Draft::rail(NEW_EPISODES, self.t("content.newEpisodes", &[]), ids)
                .drawn(Layout::Episodes)
                .at_least(1)
        })
    }

    fn what_is_new(&self, show: &db::FreshShow) -> String {
        let season = show.season.to_string();
        if show.fresh == 1 {
            let episode = show.episode.to_string();
            return self.t(
                "content.noteEpisode",
                &[("season", &season), ("episode", &episode)],
            );
        }
        let count = show.fresh.to_string();
        self.t("content.noteNewEpisodes", &[("count", &count)])
    }

    /// What is trending, in order: what the household watched most this month
    /// when it is a household of several, then what the world is watching that
    /// the library holds.
    pub(super) fn trending(&self) -> Option<Draft> {
        let ids = world::blend(
            super::trending_ids(self.pool, TOP),
            self.viewer.household,
            &self.viewer.world,
            TOP,
        );
        Some(
            Draft::rail(TRENDING, self.t("content.trending", &[]), ids)
                .drawn(Layout::Ranked)
                .at_least(MIN_RANKED),
        )
    }

    /// What the viewer saved and has not finished, the latest save first.
    pub(super) fn saved(&self) -> Option<Draft> {
        let mut waiting: Vec<(&String, i64)> = self
            .viewer
            .history
            .iter()
            .filter(|(id, e)| e.listed && e.finished == 0 && self.catalog.get(id).is_some())
            .map(|(id, e)| (id, e.last_at))
            .collect();
        waiting.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
        let ids = waiting.into_iter().map(|(id, _)| id.clone()).collect();
        Some(
            Draft::rail(MY_LIST, self.t("nav.myList", &[]), ids)
                .drawn(Layout::Shelf)
                .at_least(MIN_SAVED),
        )
    }

    /// What the viewer loved long enough ago to want again.
    pub(super) fn again(&self) -> Option<Draft> {
        let before = self.viewer.now - AGAIN_AFTER_DAYS * DAY;
        let mut loved: Vec<(&String, f32)> = self
            .viewer
            .history
            .iter()
            .filter(|(_, e)| e.finished > 0 && e.last_at > 0 && e.last_at < before)
            .filter_map(|(id, e)| {
                let title = self.catalog.get(id)?;
                let weight = taste::weight(e, title.facts.show, e.last_at);
                (weight >= LOVED).then(|| (id, weight * quality(title)))
            })
            .collect();
        loved.sort_by(|a, b| b.1.total_cmp(&a.1).then_with(|| a.0.cmp(b.0)));
        let ids = loved.into_iter().map(|(id, _)| id.clone()).take(FETCH).collect();
        Some(
            Draft::rail(WATCH_AGAIN, self.t("content.watchAgain", &[]), ids)
                .at_least(MIN_ITEMS + 1),
        )
    }
}
