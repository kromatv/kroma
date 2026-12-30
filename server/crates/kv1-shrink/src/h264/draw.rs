//! The squares of a picture, drawn as the film has them and made smaller.

mod alone;
mod left;
mod moved;
mod piece;

use super::alone::{Has, draw_whole};
use super::block::{Block, Face, PLACES};
use super::levels::Levels;
use super::moved::Mover;
use super::picture::Kept;
use super::scale::Scales;
use super::slice::Square;
use super::vectors::{Motion, Vectors, around};
use crate::coarser::COARSEST;
use crate::sets::Weight;
use alone::Told;
use piece::{Piece, Sort};

/// Where the squares of a picture are drawn.
pub(crate) struct Table {
    mover: Mover,
    coefficients: [i16; 64],
    told: Told,
}

/// How the squares of a slice are drawn and made smaller.
pub(crate) struct Draw<'a> {
    pub(crate) table: &'a mut Table,
    pub(crate) scales: &'a Scales,
    pub(crate) vectors: Vectors<'a>,
    /// The pictures of both lists it is drawn from, and what each weighs.
    pub(crate) others: [Vec<&'a Kept>; 2],
    pub(crate) weights: Weights,
    pub(crate) kept: &'a mut Kept,
    /// The number of its first square.
    pub(crate) first: usize,
    /// How much coarser the levels become.
    pub(crate) more: i32,
    /// Whether squares drawn from other pictures make up for what was lost in those.
    pub(crate) makes_up: bool,
}

/// What the pictures a slice is drawn from weigh.
pub(crate) enum Weights {
    Evenly,
    /// Each on its own.
    Each([Vec<Weight>; 2]),
    /// Every two of them together, by the first and then the second.
    Pairs(Vec<Vec<[Weight; 2]>>),
}

impl Default for Table {
    fn default() -> Self {
        Self {
            mover: Mover::default(),
            coefficients: [0; 64],
            told: Told::default(),
        }
    }
}

impl Table {
    /// Begins a picture of so many squares across.
    pub(crate) fn begin(&mut self, across: usize) {
        self.told.begin(across);
    }
}

impl Weights {
    fn of(&self, motion: &Motion) -> Option<[Weight; 2]> {
        let [first, second] = motion.numbers.map(|number| number.max(0) as usize);
        let both = match self {
            Self::Evenly => return None,
            Self::Each(weights) => {
                let weight = |list: usize, nth: usize| match motion.is_from(list) {
                    true => weights[list][nth],
                    false => Weight::of(0),
                };
                [weight(0, first), weight(1, second)]
            }
            Self::Pairs(pairs) if motion.is_from(0) && motion.is_from(1) => pairs[first][second],
            Self::Pairs(_) => return None,
        };
        (!both.into_iter().all(Weight::is_even)).then_some(both)
    }
}

impl Draw<'_> {
    /// Keeps where the parts of a square come from, for those after it.
    pub(crate) fn follow(&mut self, square: &Square) -> Option<()> {
        let motions = &mut self.kept.motions;
        self.vectors.follow(motions, square.address, &square.block)
    }

    /// Says that a square is skipped where nothing is left to say of it.
    pub(crate) fn skip(&mut self, square: &mut Square) {
        let Square { address, block, .. } = square;
        if block.held == 0
            && self
                .vectors
                .may_skip((&mut self.kept.motions, *address), block)
        {
            block.is_skipped = true;
            block.is_in_eights = false;
        }
    }

    /// Draws a square that was followed in both pictures, and makes it smaller. Answers
    /// whether all of it moves alike.
    pub(crate) fn square(&mut self, square: &mut Square) -> bool {
        let Square {
            address,
            block,
            levels,
            ..
        } = square;
        let across = self.kept.motions.stride() / 4;
        let at = [*address % across, *address / across].map(|at| 16 * at);
        let begins = self.kept.both[0].at(at);
        let mut is_whole = false;
        match block.face {
            Face::Moved => {
                is_whole = self.moved(at, *address);
                self.added(begins, block, levels);
            }
            Face::Whole(way) => {
                self.whole(at, *address, way);
                self.whole_levels(begins, block, levels);
            }
            Face::Small => {
                self.small(at, *address, (block, levels));
                return false;
            }
        }
        self.table.told.pass(at[0] / 16, None);
        is_whole
    }

    /// How coarse the levels of a square become.
    pub(crate) fn aim(&self, block: &Block) -> i32 {
        (block.coarseness + self.more).min(COARSEST)
    }

    /// Where the square of four number `nth` begins in a plane, after the first of its
    /// square.
    fn offset(&self, nth: usize) -> usize {
        let [across, down] = PLACES[nth];
        4 * (across + down * self.kept.both[0].stride)
    }

    /// Adds what the levels of a square drawn from other pictures say.
    fn added(&mut self, begins: usize, block: &mut Block, levels: &mut Levels) {
        let sort = if block.is_in_eights {
            Sort::Eight
        } else {
            Sort::Fours
        };
        let held = block.held;
        for quarter in (0..4).filter(|nth| held >> nth & 1 == 1) {
            let first = 4 * quarter;
            let piece = Piece {
                sort,
                at: begins + self.offset(first),
                first,
                is_alone: false,
            };
            self.piece(piece, block, levels);
        }
    }

    fn whole(&mut self, at: [usize; 2], address: usize, way: u8) {
        let across = self.kept.motions.stride() / 4;
        let around = around(across, (address, self.first));
        let has = Has {
            left: around.left,
            above: around.above,
            corner: around.above_left,
            further: around.above_right,
        };
        for plane in &mut self.kept.both {
            let (at, stride) = (plane.at(at), plane.stride);
            draw_whole(way, (&mut plane.each, stride), (at, has));
        }
    }
}
