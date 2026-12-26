//! The sections laid across the films page and the series page: titles that fit
//! the viewer, collections of that kind and rows of it read off their taste,
//! in the order the page lays them.

use std::collections::VecDeque;

use serde::Deserialize;

use crate::model::Layout;
use crate::services::reco::Title;

use super::board::{Board, Draft};

const TITLE_BANDS: usize = 4;
const TITLE_DEPTH: usize = 6;
const TURNING: usize = TITLE_BANDS * 2;
const MAX_BANDS: usize = 10;
pub(super) const TITLE_FIRST: [usize; 4] = [0, 2, 1, 2];
const COLLECTION_FIRST: [usize; 4] = [1, 2, 0, 2];

/// The page the sections are laid across: the films or the series.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Browse {
    Movies,
    Shows,
}

/// The order the page is in, which decides the rows its sections lead with.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BrowseSort {
    #[default]
    Added,
    Release,
    Title,
    Rating,
}

impl Browse {
    pub(super) fn name(self) -> &'static str {
        if self == Self::Movies { "movies" } else { "shows" }
    }

    pub(super) fn holds(self, title: &Title) -> bool {
        title.facts.show == (self == Self::Shows)
    }
}

impl<'a> Board<'a> {
    /// The sections of `browse` in `sort` order on the viewer's `day`, in the
    /// order the page lays them: a title first on an odd day and a collection
    /// on an even one, a row of titles between them, and never two of one
    /// shape in a row while another is left.
    pub(super) fn bands(&self, browse: Browse, sort: BrowseSort, day: i64) -> Vec<Draft> {
        let queues = [
            VecDeque::from(self.titles_of(browse, day)),
            VecDeque::from(self.collections_of(browse)),
            VecDeque::from(self.strips(browse, sort)),
        ];
        let cycle = if day % 2 == 0 { COLLECTION_FIRST } else { TITLE_FIRST };
        interleave(queues, cycle)
    }

    fn titles_of(&self, browse: Browse, day: i64) -> Vec<Draft> {
        let mut picks: Vec<&'a Title> = self
            .presentable_among(|title| browse.holds(title))
            .into_iter()
            .map(|s| s.title)
            .take(TITLE_BANDS * TITLE_DEPTH)
            .collect();
        let turning = picks.len().min(TURNING);
        if let Some(head) = picks.get_mut(..turning) {
            head.rotate_left(usize::try_from(day).unwrap_or_default() % turning.max(1));
        }
        (0..TITLE_BANDS)
            .filter_map(|band| {
                let members: Vec<&Title> = picks.iter().skip(band).step_by(TITLE_BANDS).copied().collect();
                let draft = self.spotlit(&members)?;
                Some(Draft { id: format!("spotlight:{band}"), cap: members.len(), ..draft })
            })
            .collect()
    }

    fn collections_of(&self, browse: Browse) -> Vec<Draft> {
        self.themes()
            .into_iter()
            .chain(self.curated_up_to(usize::MAX))
            .filter(|draft| draft.layout == Layout::Collection)
            .map(|draft| self.kept_to(browse, draft))
            .filter(|draft| draft.ids.len() >= draft.min)
            .collect()
    }

    /// `draft` with only the titles of `browse`, on a page where every section
    /// keeps all it holds.
    pub(super) fn kept_to(&self, browse: Browse, mut draft: Draft) -> Draft {
        draft.ids.retain(|id| self.catalog.get(id).is_some_and(|title| browse.holds(title)));
        draft.claim = None;
        draft
    }
}

pub(super) fn interleave(mut queues: [VecDeque<Draft>; 3], cycle: [usize; 4]) -> Vec<Draft> {
    let mut out = Vec::new();
    let mut last = None;
    for wanted in cycle.iter().cycle().copied() {
        if out.len() == MAX_BANDS || queues.iter().all(VecDeque::is_empty) {
            break;
        }
        let shape = next_shape(&queues, wanted, last);
        out.extend(queues.get_mut(shape).and_then(VecDeque::pop_front));
        last = Some(shape);
    }
    out
}

pub(super) fn next_shape(queues: &[VecDeque<Draft>; 3], wanted: usize, last: Option<usize>) -> usize {
    let open = |shape: &usize| queues.get(*shape).is_some_and(|queue| !queue.is_empty());
    let fresh = |shape: &usize| open(shape) && Some(*shape) != last;
    [wanted, 0, 1, 2]
        .into_iter()
        .find(fresh)
        .or_else(|| (0..3).find(open))
        .unwrap_or(wanted)
}
