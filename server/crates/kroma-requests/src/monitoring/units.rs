use std::collections::{BTreeSet, HashSet};

use crate::db;
use crate::model::MediaRequest;
use crate::tmdb::discover::DiscoverRawDetail;

/// Some seasons of a show, taken whole, and some episodes beside them.
#[derive(Debug, Default, PartialEq, Eq)]
pub(crate) struct Units {
    pub(crate) seasons: BTreeSet<u32>,
    pub(crate) episodes: HashSet<(u32, u32)>,
}

impl Units {
    /// What `req` asks for: the seasons and episodes it names, or every season
    /// TMDB lists when it names neither.
    pub(crate) fn asked_by(req: &MediaRequest, detail: &DiscoverRawDetail) -> Self {
        let seasons = match (&req.seasons, &req.episodes) {
            (Some(seasons), _) => seasons.iter().copied().collect(),
            (None, Some(_)) => BTreeSet::new(),
            (None, None) => detail.seasons.iter().map(|s| s.season).collect(),
        };
        let episodes = req.episodes.iter().flatten();
        Self {
            seasons,
            episodes: episodes.map(|e| (e.season, e.episode)).collect(),
        }
    }

    pub(crate) fn hold(&self, season: u32, episode: u32) -> bool {
        self.seasons.contains(&season) || self.episodes.contains(&(season, episode))
    }

    pub(crate) fn hold_row(&self, row: &db::WantedRow) -> bool {
        row.season
            .zip(row.episode)
            .is_some_and(|(season, episode)| self.hold(season, episode))
    }

    /// The seasons these units are in, in order.
    pub(crate) fn seasons_touched(&self) -> BTreeSet<u32> {
        let of_episodes = self.episodes.iter().map(|(season, _)| *season);
        self.seasons.iter().copied().chain(of_episodes).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lifecycle::test_fixtures::{ep, raw_detail, req, wr};
    use crate::model::{EpisodeRef, RequestKind, RequestStatus};
    use crate::tmdb::discover::RawSeason;

    fn asked(seasons: Option<Vec<u32>>, episodes: Option<Vec<EpisodeRef>>) -> Units {
        let mut request = req(RequestKind::Show, RequestStatus::Approved);
        request.seasons = seasons;
        request.episodes = episodes;
        let mut detail = raw_detail(None, None);
        detail.seasons = [1, 2].into_iter().map(listed).collect();
        Units::asked_by(&request, &detail)
    }
    fn listed(season: u32) -> RawSeason {
        RawSeason {
            season,
            name: None,
            episode_count: 0,
            air_date: None,
            poster_url: None,
        }
    }

    #[test]
    fn a_request_that_names_nothing_asks_for_every_season_listed() {
        let units = asked(None, None);

        assert_eq!(units.seasons, BTreeSet::from([1, 2]));
        assert!(units.episodes.is_empty());
    }

    #[test]
    fn a_request_for_episodes_asks_for_no_whole_season() {
        let units = asked(None, Some(vec![ep(2, 3)]));

        assert!(units.seasons.is_empty());
        assert!(units.hold(2, 3));
        assert!(!units.hold(2, 4));
    }

    #[test]
    fn a_request_for_a_season_and_an_episode_touches_both_seasons() {
        let units = asked(Some(vec![4]), Some(vec![ep(2, 3)]));

        assert_eq!(units.seasons_touched(), BTreeSet::from([2, 4]));
        assert!(units.hold(4, 9));
        assert!(units.hold(2, 3));
        assert!(!units.hold(2, 9));
    }

    #[test]
    fn a_row_that_names_no_episode_is_never_held() {
        let units = asked(Some(vec![1]), None);
        let mut film = wr(1, 1, None, "wanted");
        film.season = None;
        film.episode = None;

        assert!(units.hold_row(&wr(1, 1, None, "wanted")));
        assert!(!units.hold_row(&film));
    }
}
