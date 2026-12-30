//! Where each part of a picture comes from: what is foreseen from those round it and from
//! other pictures, and what is told.

mod foreseen;
mod motion;
mod taken;

pub(crate) use taken::Share;

use foreseen::Place;
pub(crate) use foreseen::around;
pub(crate) use motion::{Motion, Motions};

use super::block::{Block, Cut, Moves, Part, begin};
use super::sets::{Head, OfFilm};
use crate::sets::Kind;

/// What the vectors of a slice are found by.
pub(crate) struct Vectors<'a> {
    film: &'a OfFilm,
    head: &'a Head,
    /// The place of the picture among those shown, and of those in each list.
    order: i32,
    lists: &'a [Vec<i32>; 2],
    /// The number of each of them among all the picture is drawn from.
    from: [Vec<i8>; 2],
    /// How the first picture of the second list moved.
    lender: Option<&'a Motions>,
}

impl<'a> Vectors<'a> {
    /// For a slice of the picture at `order`, drawn from the pictures at the places in
    /// `lists`, which `motions` learn of.
    pub(crate) fn new(
        (film, head): (&'a OfFilm, &'a Head),
        (order, lists): (i32, &'a [Vec<i32>; 2]),
        (motions, lender): (&mut Motions, Option<&'a Motions>),
    ) -> Self {
        let from = lists.each_ref().map(|list| {
            let from = list.iter().map(|order| motions.number_of(*order));
            from.collect()
        });
        Self {
            film,
            head,
            order,
            lists,
            from,
            lender,
        }
    }

    /// Finds where the parts of `block`, the square number `address`, come from. `None`
    /// where the slice names pictures it does not have.
    pub(crate) fn follow(
        &self,
        motions: &mut Motions,
        address: usize,
        block: &Block,
    ) -> Option<()> {
        let mut place = Place::new(motions, (address, self.head.first));
        if block.is_alone() {
            place.fill(Part::WHOLE, Motion::NONE);
            return Some(());
        }
        if block.is_skipped && self.head.kind == Kind::One {
            let vector = place.skipped();
            let motion = self.motion((1, [0; 2]), [vector, [0; 2]]);
            place.fill(Part::WHOLE, motion);
            return Some(());
        }
        let is_foreseen = |nth: usize| block.moves.quarters[nth].lists == 0;
        if (0..4).any(is_foreseen) {
            self.foreseen(&mut place, is_foreseen)?;
        }
        self.parts(&mut place, block);
        Some(())
    }

    /// Follows the parts of a square that are told how they move.
    fn parts(&self, place: &mut Place, block: &Block) {
        let Moves { cut, quarters } = &block.moves;
        let told = quarters.iter().enumerate().filter(|(_, of)| of.lists != 0);
        if *cut == Cut::Quarters {
            for (nth, quarter) in told {
                for part in quarter.cut.parts(begin(nth), 2) {
                    self.part(place, block, (part, None));
                }
            }
        } else if told.count() == 4 {
            for (nth, part) in cut.parts([0; 2], 4).enumerate() {
                self.part(place, block, (part, Some((*cut, nth))));
            }
        }
    }

    /// Whether a square that holds no levels, and was followed, moves as one that is
    /// skipped does.
    pub(crate) fn may_skip(
        &self,
        (motions, address): (&mut Motions, usize),
        block: &Block,
    ) -> bool {
        if self.head.kind == Kind::Both || block.is_alone() || block.moves.cut != Cut::Whole {
            return block.is_foreseen();
        }
        let vector = motions.at(motions.begins(address)).vectors[0];
        let is_first = block.moves.quarters[0].numbers[0] == 0;
        is_first && vector == Place::new(motions, (address, self.head.first)).skipped()
    }

    /// Follows a part that is told how it moves, the number `nth` of a square that is cut
    /// in one or two if it is told.
    fn part(&self, place: &mut Place, block: &Block, (part, half): (Part, Option<(Cut, usize)>)) {
        let quarter = &block.moves.quarters[part.quarter()];
        let told = part.at[0] + 4 * part.at[1];
        let vectors = [0, 1].map(|list| {
            if quarter.lists >> list & 1 == 0 {
                return [0; 2];
            }
            let number = quarter.numbers[list] as i8;
            let from = place.foreseen((list, number), part, half);
            let more = block.further[list][told];
            [0, 1].map(|side| from[side].wrapping_add(more[side]))
        });
        place.fill(part, self.motion((quarter.lists, quarter.numbers), vectors));
    }

    fn motion(&self, (lists, numbers): (u8, [u8; 2]), vectors: [[i16; 2]; 2]) -> Motion {
        let mut motion = Motion {
            vectors,
            ..Motion::NONE
        };
        for list in 0..2 {
            if lists >> list & 1 == 1 {
                let number = numbers[list];
                motion.numbers[list] = number as i8;
                motion.from[list] = self.from[list][usize::from(number)];
            }
        }
        motion
    }
}
