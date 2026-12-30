use super::Draw;
use super::piece::{Piece, Sort};
use crate::h264::alone::{Border, Has, MEAN};
use crate::h264::block::{Block, PLACES, number_of};
use crate::h264::levels::Levels;
use crate::h264::vectors::around;
use crate::tree::Around;

/// Which way the squares of four are drawn, those of the last column of the square at the
/// left and the last row of those above.
#[derive(Default)]
pub(super) struct Told {
    left: [u8; 4],
    above: Vec<[u8; 4]>,
}

impl Told {
    pub(super) fn begin(&mut self, across: usize) {
        self.above.clear();
        self.above.resize(across, [MEAN; 4]);
        self.left = [MEAN; 4];
    }

    /// For the square in `column`, which has these `around` it.
    fn ways(&self, column: usize, around: Around) -> Ways {
        Ways {
            around,
            left: self.left,
            above: self.above[column],
            each: [MEAN; 16],
        }
    }

    /// Goes on after the square in `column`, whose squares of four are drawn in `ways`.
    pub(super) fn pass(&mut self, column: usize, ways: Option<&[u8; 16]>) {
        let of = |at: usize| ways.map_or(MEAN, |ways| ways[at]);
        self.left = [3, 7, 11, 15].map(of);
        self.above[column] = [12, 13, 14, 15].map(of);
    }
}

/// The ways in which the squares of four of a square are drawn, and what is beside it.
struct Ways {
    around: Around,
    left: [u8; 4],
    above: [u8; 4],
    each: [u8; 16],
}

/// A square that is drawn at once: where it lies, its number, and how wide it is, in
/// squares of four.
#[derive(Clone, Copy)]
struct Small {
    at: [usize; 2],
    first: usize,
    wide: usize,
}

impl Ways {
    /// The way that is foreseen of a square of four by those at its left and above it.
    fn likely(&self, [x, y]: [usize; 2]) -> u8 {
        let left = match x {
            0 => self.around.left.then(|| self.left[y]),
            _ => Some(self.each[4 * y + x - 1]),
        };
        let above = match y {
            0 => self.around.above.then(|| self.above[x]),
            _ => Some(self.each[4 * y + x - 4]),
        };
        left.zip(above)
            .map_or(MEAN, |(left, above)| left.min(above))
    }

    /// The way of `small`, of which `told` is told.
    fn next(&mut self, Small { at, wide, .. }: Small, told: Option<u8>) -> u8 {
        let likely = self.likely(at);
        let way = told.map_or(likely, |way| way + u8::from(way >= likely));
        for nth in 0..wide * wide {
            self.each[at[0] + nth % wide + 4 * (at[1] + nth / wide)] = way;
        }
        way
    }

    /// Which samples round `small` are there.
    fn has(&self, small: Small) -> Has {
        let around = &self.around;
        let [x, y] = small.at.map(|at| at > 0);
        Has {
            left: x || around.left,
            above: y || around.above,
            corner: match (x, y) {
                (false, false) => around.above_left,
                (false, _) => around.left,
                (_, false) => around.above,
                _ => true,
            },
            further: self.has_further(small),
        }
    }

    /// Whether the samples further along above `small` are there.
    fn has_further(&self, Small { at, first, wide }: Small) -> bool {
        match (at[0] + wide, at[1]) {
            (4, 0) => self.around.above_right,
            (_, 0) => self.around.above,
            (4, _) => false,
            (x, y) => number_of([x, y - 1]) < first,
        }
    }
}

impl Draw<'_> {
    /// Draws a square by squares of four or of eight, each from the samples round it.
    pub(super) fn small(
        &mut self,
        at: [usize; 2],
        address: usize,
        (block, levels): (&mut Block, &mut Levels),
    ) {
        let across = self.kept.motions.stride() / 4;
        let around = around(across, (address, self.first));
        let mut ways = self.table.told.ways(at[0] / 16, around);
        let (sort, wide) = if block.is_in_eights {
            (Sort::Eight, 2)
        } else {
            (Sort::Four, 1)
        };
        let begins = self.kept.both[0].at(at);
        for (first, at) in PLACES.into_iter().enumerate().step_by(wide * wide) {
            let small = Small { at, first, wide };
            let way = ways.next(small, block.ways[at[0] + 4 * at[1]]);
            let piece = Piece {
                sort,
                at: begins + self.offset(first),
                first,
                is_alone: true,
            };
            self.border(piece, way, ways.has(small));
            self.piece(piece, block, levels);
        }
        self.table.told.pass(at[0] / 16, Some(&ways.each));
    }

    /// Draws `piece` from the samples round it.
    fn border(&mut self, piece: Piece, way: u8, has: Has) {
        let side = piece.high();
        for plane in &mut self.kept.both {
            let stride = plane.stride;
            let mut round = Border::new(side, (&plane.each, stride), (piece.at, has));
            if piece.sort == Sort::Eight {
                round = round.smoothed();
            }
            round.draw(way, (&mut plane.each, stride), piece.at);
        }
    }
}
