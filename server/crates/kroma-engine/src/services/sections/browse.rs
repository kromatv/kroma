//! The spotlight of the films page and of the series page: on one day a title
//! of that kind that fits the viewer well, on the next a collection of it.

use serde::Deserialize;

use crate::model::Layout;
use crate::services::reco::Title;

use super::board::{Board, Draft};

const PICKS: usize = 5;
const DAY: i64 = 86_400;

/// The page a band heads: the films or the series.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Browse {
    Movies,
    Shows,
}

impl Browse {
    fn holds(self, title: &Title) -> bool {
        title.facts.show == (self == Self::Shows)
    }
}

impl<'a> Board<'a> {
    /// The spotlight of `browse`: a collection of that kind on an even day when
    /// one holds enough of them, one of the titles that fit the viewer best
    /// otherwise, a different one each such day.
    pub(super) fn band(&self, browse: Browse) -> Option<Draft> {
        let day = self.viewer.now.div_euclid(DAY);
        let title = || self.pick(browse, day);
        let collection = || self.collection_of(browse);
        if day % 2 == 0 {
            collection().or_else(title)
        } else {
            title().or_else(collection)
        }
    }

    fn pick(&self, browse: Browse, day: i64) -> Option<Draft> {
        let mut picks: Vec<&'a Title> = self
            .presentable_among(|title| browse.holds(title))
            .into_iter()
            .map(|s| s.title)
            .take(PICKS)
            .collect();
        let turn = usize::try_from(day / 2).unwrap_or_default() % picks.len().max(1);
        picks.rotate_left(turn);
        self.spotlit(&picks)
    }

    fn collection_of(&self, browse: Browse) -> Option<Draft> {
        self.themes()
            .into_iter()
            .chain(self.curated_up_to(usize::MAX))
            .filter(|draft| draft.layout == Layout::Collection)
            .map(|mut draft| {
                draft.ids.retain(|id| self.catalog.get(id).is_some_and(|title| browse.holds(title)));
                draft
            })
            .find(|draft| draft.ids.len() >= draft.min)
    }
}
