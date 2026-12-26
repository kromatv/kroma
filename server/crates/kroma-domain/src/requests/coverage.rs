use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use super::EpisodeRef;

/// What a show request covers: the union of whole `seasons` and individual
/// `episodes`; both `None` means the whole show. The same shape
/// `PUT /api/requests/:id/coverage` accepts, so the editor reads and writes one
/// vocabulary.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestCoverage {
    pub seasons: Option<Vec<u32>>,
    pub episodes: Option<Vec<EpisodeRef>>,
}

impl RequestCoverage {
    /// The same units in order, each named once. A list that names nothing is
    /// no list, so two empty ones are the whole show.
    pub fn sorted(self) -> Self {
        Self {
            seasons: sorted(self.seasons),
            episodes: sorted(self.episodes),
        }
    }

    /// What this and `more` cover together. The whole show absorbs any other
    /// ask, so a narrow one never shrinks a broader one.
    pub fn joined(self, more: Self) -> Self {
        let whole_show = Self::default();
        if self == whole_show || more == whole_show {
            return whole_show;
        }
        Self {
            seasons: both(self.seasons, more.seasons),
            episodes: both(self.episodes, more.episodes),
        }
        .sorted()
    }
}

fn sorted<T: Ord>(units: Option<Vec<T>>) -> Option<Vec<T>> {
    let units: BTreeSet<T> = units?.into_iter().collect();
    (!units.is_empty()).then(|| units.into_iter().collect())
}

fn both<T>(held: Option<Vec<T>>, asked: Option<Vec<T>>) -> Option<Vec<T>> {
    Some(held.into_iter().chain(asked).flatten().collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn covers(seasons: &[u32], episodes: &[(u32, u32)]) -> RequestCoverage {
        let episode = |&(season, episode): &(u32, u32)| EpisodeRef { season, episode };
        RequestCoverage {
            seasons: Some(seasons.to_vec()).filter(|s| !s.is_empty()),
            episodes: Some(episodes.iter().map(episode).collect())
                .filter(|e: &Vec<_>| !e.is_empty()),
        }
    }

    #[test]
    fn the_whole_show_absorbs_any_ask() {
        let whole = RequestCoverage::default();

        assert_eq!(whole.clone().joined(covers(&[], &[(1, 3)])), whole);
        assert_eq!(whole.clone().joined(covers(&[2], &[])), whole);
        assert_eq!(covers(&[1], &[]).joined(whole.clone()), whole);
    }

    #[test]
    fn two_asks_cover_what_either_does_in_order_and_once() {
        let joined = |held: RequestCoverage, asked| held.joined(asked);

        assert_eq!(
            joined(covers(&[1], &[]), covers(&[2, 1], &[])),
            covers(&[1, 2], &[])
        );
        assert_eq!(
            joined(covers(&[], &[(1, 4)]), covers(&[], &[(1, 3), (1, 4)])),
            covers(&[], &[(1, 3), (1, 4)])
        );
        assert_eq!(
            joined(covers(&[2], &[]), covers(&[], &[(1, 5)])),
            covers(&[2], &[(1, 5)])
        );
    }

    #[test]
    fn lists_that_name_nothing_are_the_whole_show() {
        let nothing = RequestCoverage {
            seasons: Some(Vec::new()),
            episodes: Some(Vec::new()),
        };

        assert_eq!(nothing.sorted(), RequestCoverage::default());
        assert_eq!(
            covers(&[3, 1, 1], &[(2, 1), (1, 2), (1, 2)]).sorted(),
            covers(&[1, 3], &[(1, 2), (2, 1)])
        );
    }
}
