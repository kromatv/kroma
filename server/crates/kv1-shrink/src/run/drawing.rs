use super::Tools;
use crate::coarser::Coarser;
use crate::exact::Ways;
use crate::follow::Means;
use crate::picture::Kept;
use crate::sets::{Head, Way};
use crate::tree::Around;
use crate::vectors::{Motions, Vectors};

/// What a slice is drawn with.
pub(super) struct Drawing<'a> {
    pub(super) tools: &'a Tools,
    /// The place of its picture among those shown.
    pub(super) order: i32,
    pub(super) head: &'a Head,
    pub(super) way: &'a Way,
}

/// The pictures of both lists a slice is drawn from.
pub(super) struct Others<'a> {
    /// Their places among those shown.
    pub(super) lists: [Vec<i32>; 2],
    pub(super) kept: [Vec<&'a Kept>; 2],
}

impl Drawing<'_> {
    /// The places of the pictures of both lists.
    pub(super) fn lists(&self) -> [Vec<i32>; 2] {
        let leans = self.head.leans.iter().filter(|lean| lean.is_drawn_from);
        let places = leans.map(|lean| self.order + lean.after);
        let (before, after): (Vec<i32>, Vec<i32>) = places.partition(|place| *place < self.order);
        let both = [
            [&before[..], &after].concat(),
            [&after[..], &before].concat(),
        ];
        [0, 1].map(|list| {
            let all = &both[list];
            let chosen = self.head.drawn.chosen[list].as_ref();
            let nth = |at: usize| chosen.map_or(at, |chosen| chosen[at]) % all.len().max(1);
            let count = self.head.drawn.counts[list];
            let places = (0..count).map(|at| all.get(nth(at)).copied());
            places.map(|place| place.unwrap_or(self.order)).collect()
        })
    }

    pub(super) fn means<'a>(&'a self, coarser: &'a Coarser) -> Means<'a> {
        Means {
            film: &self.way.film,
            shapes: &self.tools.shapes,
            coarser,
        }
    }

    /// What the vectors of the tree at `at` are found by.
    pub(super) fn vectors<'a>(
        &'a self,
        others: &'a Others,
        (at, around): ([usize; 2], Around),
    ) -> Vectors<'a> {
        let film = &self.way.film;
        Vectors {
            drawn: &self.head.drawn,
            kind: self.head.kind,
            sizes: [self.way.pictures.together, film.blocks[1]],
            picture: film.size,
            order: self.order,
            lists: &others.lists,
            is_forward: others
                .lists
                .iter()
                .flatten()
                .all(|order| *order <= self.order),
            lender: self.lender(others),
            around,
            tree: at.map(|at| at as i32),
            is_one_slice: self.head.address == 0,
        }
    }

    fn lender<'a>(&self, others: &Others<'a>) -> Option<&'a Motions> {
        let (list, number) = self.head.drawn.lender?;
        others.kept[list].get(number).map(|kept| &kept.motions)
    }

    /// What a tree is drawn exactly by.
    pub(super) fn ways(&self, around: Around) -> Ways<'_> {
        let film = &self.way.film;
        Ways {
            film,
            shapes: &self.tools.shapes,
            turns: &self.tools.turns,
            shifts: self.head.shifts,
            around,
            together: film.blocks[1] - self.way.pictures.varies.unwrap_or_default(),
        }
    }
}
