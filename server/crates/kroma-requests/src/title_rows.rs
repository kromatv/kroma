//! The wanted rows of one title, which differ only by the unit they name.

use crate::db::{self, WantedRow};
use crate::monitoring::{RosterEpisode, Units};

/// What every wanted row of one title says the same.
pub(crate) struct TitleRows<'a> {
    pub(crate) request_id: Option<&'a str>,
    pub(crate) tmdb_id: u64,
    pub(crate) imdb_id: Option<&'a str>,
    pub(crate) title: &'a str,
    pub(crate) year: Option<u32>,
}

impl TitleRows<'_> {
    /// The one row of a film, searched for from `air_date` on, or from now when
    /// it is `None`.
    pub(crate) fn movie(&self, air_date: Option<String>) -> WantedRow {
        self.row("movie", None, air_date)
    }

    pub(crate) fn episode(&self, episode: &RosterEpisode) -> WantedRow {
        let unit = (episode.season, episode.episode);
        self.row("episode", Some(unit), episode.air_date.clone())
    }

    /// A row for each episode of `listed` that is one of `wanted`.
    pub(crate) fn episodes(&self, listed: &[RosterEpisode], wanted: &Units) -> Vec<WantedRow> {
        let is_wanted = |e: &&RosterEpisode| wanted.hold(e.season, e.episode);
        listed
            .iter()
            .filter(is_wanted)
            .map(|e| self.episode(e))
            .collect()
    }

    fn row(&self, kind: &str, unit: Option<(u32, u32)>, air_date: Option<String>) -> WantedRow {
        let (season, episode) = unit.unzip();
        WantedRow {
            id: db::unit_id(kind, self.tmdb_id, season, episode),
            request_id: self.request_id.map(str::to_string),
            kind: kind.into(),
            tmdb_id: self.tmdb_id,
            imdb_id: self.imdb_id.map(str::to_string),
            title: self.title.into(),
            year: self.year,
            season,
            episode,
            air_date,
            status: "wanted".into(),
            last_search_at: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROWS: TitleRows = TitleRows {
        request_id: Some("r1"),
        tmdb_id: 42,
        imdb_id: Some("tt42"),
        title: "Title",
        year: Some(2020),
    };

    #[test]
    fn a_films_row_names_no_unit_and_carries_its_release() {
        let row = ROWS.movie(Some("2026-01-01".into()));

        assert_eq!(row.id, db::unit_id("movie", 42, None, None));
        assert_eq!(
            (row.kind.as_str(), row.season, row.episode),
            ("movie", None, None)
        );
        assert_eq!(row.air_date.as_deref(), Some("2026-01-01"));
        assert_eq!(row.request_id.as_deref(), Some("r1"));
    }

    #[test]
    fn an_episodes_row_names_its_unit_and_is_wanted() {
        let episode = RosterEpisode {
            season: 2,
            episode: 3,
            air_date: None,
        };

        let row = ROWS.episode(&episode);

        assert_eq!(row.id, db::unit_id("episode", 42, Some(2), Some(3)));
        assert_eq!((row.season, row.episode), (Some(2), Some(3)));
        assert_eq!((row.status.as_str(), row.air_date), ("wanted", None));
        assert_eq!(
            (row.imdb_id.as_deref(), row.year),
            (Some("tt42"), Some(2020))
        );
    }
}
