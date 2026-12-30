use super::picture::{Read, Said};
use super::{By, Tools};
use crate::coarser::COARSEST;
use crate::exact::Ways;
use crate::picture::Kept;
use crate::sets::{Head, Smaller, Way};
use crate::shelf::Shelf;
use crate::slice::Slice;
use crate::tree::Around;
use crate::vectors::{Motions, Vectors};

/// What a slice is drawn with.
pub(super) struct Drawing<'a> {
    tools: &'a Tools,
    smaller: Smaller,
    picture: &'a Read<'a>,
    head: &'a Head,
    way: &'a Way,
}

/// The pictures of both lists a slice is drawn from.
pub(super) struct Others<'a> {
    /// Their places among those shown.
    pub(super) lists: [Vec<i32>; 2],
    pub(super) kept: [Vec<&'a Kept>; 2],
}

impl<'a> Others<'a> {
    /// Those `drawing` names, or `None` where one is not on the `shelf`.
    pub(super) fn new(drawing: &Drawing, shelf: &'a Shelf<Kept>) -> Option<Self> {
        let lists = drawing.lists();
        let of = |list: &Vec<i32>| list.iter().map(|order| shelf.of(*order)).collect();
        let [first, second]: [Option<Vec<&Kept>>; 2] = lists.each_ref().map(of);
        Some(Self {
            kept: [first?, second?],
            lists,
        })
    }
}

impl<'a> Drawing<'a> {
    pub(super) fn new(by: By<'a>, picture: &'a Read<'a>, said: &'a Said<'a>) -> Self {
        Self {
            tools: by.tools,
            smaller: by.smaller(said.way),
            picture,
            head: &said.head,
            way: said.way,
        }
    }

    /// The slice, of which `plain` is all it says.
    pub(super) fn slice(&self, plain: &'a [u8]) -> Slice<'a> {
        Slice {
            way: self.way,
            head: self.head,
            shapes: &self.tools.shapes,
            plain,
            smaller: self.smaller,
            aim: (self.head.coarseness + self.smaller.more[0]).min(COARSEST),
        }
    }

    /// The places of the pictures of both lists.
    pub(super) fn lists(&self) -> [Vec<i32>; 2] {
        let leans = self.head.leans.iter().filter(|lean| lean.is_drawn_from);
        let places = leans.map(|lean| self.picture.order + lean.after);
        let (before, after): (Vec<i32>, Vec<i32>) =
            places.partition(|place| *place < self.picture.order);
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
            places
                .map(|place| place.unwrap_or(self.picture.order))
                .collect()
        })
    }

    /// What its vectors are found by, from its first tree on.
    pub(super) fn vectors<'b>(&'b self, others: &'b Others) -> Vectors<'b> {
        let film = &self.way.film;
        Vectors {
            drawn: &self.head.drawn,
            kind: self.head.kind,
            sizes: [self.way.pictures.together, film.blocks[1]],
            picture: film.size,
            order: self.picture.order,
            lists: &others.lists,
            is_forward: others
                .lists
                .iter()
                .flatten()
                .all(|order| *order <= self.picture.order),
            lender: self.lender(others),
            around: Around::default(),
            tree: [0; 2],
            is_one_slice: self.head.address == 0,
        }
    }

    fn lender<'b>(&self, others: &Others<'b>) -> Option<&'b Motions> {
        let (list, number) = self.head.drawn.lender?;
        others.kept[list].get(number).map(|kept| &kept.motions)
    }

    /// What its trees are drawn by, from its first on.
    pub(super) fn ways(&self) -> Ways<'_> {
        let film = &self.way.film;
        let mut leans = self.head.leans.iter();
        Ways {
            film,
            shapes: &self.tools.shapes,
            turns: &self.tools.turns,
            more: self.smaller.more,
            shifts: self.head.shifts,
            around: Around::default(),
            together: self.way.together(),
            makes_up: !leans.any(|lean| lean.is_drawn_from && lean.after > 0),
        }
    }
}
