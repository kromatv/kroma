use super::picture::Said;
use crate::coarser::COARSEST;
use crate::h264::draw::Weights;
use crate::h264::left::Chroma;
use crate::h264::picture::Kept;
use crate::h264::sets::Both;
use crate::h264::slice::Slice;
use crate::h264::vectors::Share;
use crate::sets::{Kind, Weight};
use crate::shelf::Shelf;

/// The pictures of both lists of a slice, or `None` where one is not on the `shelf`.
pub(super) fn others<'a>(said: &Said, shelf: &'a Shelf<Kept>) -> Option<[Vec<&'a Kept>; 2]> {
    let of = |list: &Vec<i32>| list.iter().map(|order| shelf.of(*order)).collect();
    let [first, second]: [Option<Vec<&Kept>>; 2] = said.lists.each_ref().map(of);
    Some([first?, second?])
}

impl Said<'_> {
    /// The slice, and how coarse its levels are to be.
    pub(super) fn slice(&self) -> Slice<'_> {
        Slice {
            way: self.way,
            head: &self.head,
            plain: &self.plain,
            aim: (self.head.coarseness + self.way.more).min(COARSEST),
        }
    }

    /// What the levels of its chroma fit.
    pub(super) fn chroma(&self) -> Chroma {
        Chroma {
            more: self.way.more,
            shifts: self.way.pictures.shifts,
        }
    }

    /// Whether the squares of a slice of the picture at `order` make up for what was lost
    /// in those it is drawn from: not where one of these is shown after it.
    pub(super) fn makes_up(&self, order: i32) -> bool {
        self.lists.iter().flatten().all(|other| *other < order)
    }

    /// What the pictures weigh a slice of the one at `order` is drawn from.
    pub(super) fn weights(&self, order: i32) -> Weights {
        if let Some(weights) = &self.head.weights {
            return Weights::Each(weights.clone());
        }
        if self.head.kind != Kind::Both || self.way.pictures.both != Both::ByTheirPlaces {
            return Weights::Evenly;
        }
        let [first, second] = &self.lists;
        let pairs = first.iter().map(|one| {
            let pairs = second.iter().map(|other| pair(order, [*one, *other]));
            pairs.collect()
        });
        Weights::Pairs(pairs.collect())
    }
}

/// How two pictures weigh for the one at `order`, by how far away each is shown.
fn pair(order: i32, both: [i32; 2]) -> [Weight; 2] {
    let weights = Share::between(order, both).weights();
    weights.map(|by| Weight {
        parts: 5,
        by,
        more: 0,
    })
}
