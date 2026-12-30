//! The edges between the blocks of a picture, which are smoothed once it is drawn, to
//! the last bit: in the picture as the film has it, and in the one it becomes.

mod chroma;
mod smoothed;

pub(crate) use chroma::OfChroma;
pub(crate) use smoothed::Smoother;

use crate::tree::Square;
use crate::vectors::{Motion, Motions};

/// What is known of a square of four samples a side: that its block is drawn from its
/// own picture, and that it has levels of the luma, in the film and as it becomes.
const IS_ALONE: u8 = 0b100;
/// How strongly half of the edge of a square is smoothed: two bits for each of both
/// pictures.
const STRONGLY: u8 = 0b1010;
const A_LITTLE: u8 = 0b0101;

/// The edges of a picture.
#[derive(Clone, Debug, Default)]
pub(crate) struct Edges {
    /// How many squares of eight samples a side there are across and down.
    size: [usize; 2],
    /// What each square of four samples a side is.
    what: Vec<u8>,
    /// How strongly the edge at the left of each square of eight is smoothed, and that
    /// above it: its first half in the low bits, the other in the high ones.
    strengths: [Vec<u8>; 2],
    /// How coarse the levels of each square of eight are in both pictures.
    coarseness: [Vec<i8>; 2],
}

/// Half of the edge of a square of eight samples: at which side of it, the square, and
/// how far up its bits are.
struct Half {
    side: usize,
    square: usize,
    up: usize,
}

/// What learns where the edges of a picture are.
pub(crate) trait Learn {
    /// Learns the edges of a square whose levels are told together. `has` says whether
    /// it has any of the luma in both pictures.
    fn square(&mut self, square: Square, is_alone: bool, has: [bool; 2]);

    /// Learns the edges of a part that moves on its own. Those it meets where it moves
    /// as what is beside it are none.
    fn part(&mut self, place: ([i16; 2], [u8; 2]), motion: Motion, motions: &Motions);
}

impl Learn for Edges {
    fn square(&mut self, square: Square, is_alone: bool, has: [bool; 2]) {
        let what = u8::from(has[0]) | u8::from(has[1]) << 1 | if is_alone { IS_ALONE } else { 0 };
        let size = [1 << square.size; 2];
        let across = 2 * self.size[0];
        self.each_side(square.at, size, |edges, half, [column, row]| {
            let both = what | edges.what[row * across + column];
            let strength = if both & IS_ALONE > 0 {
                STRONGLY
            } else {
                both & 1 | (both & 2) << 1
            };
            edges.strengths[half.side][half.square] |= strength << half.up;
        });
        let [column, row] = square.at.map(|at| at as usize / 4);
        let [begins, side] = [row * across + column, size[0] / 4];
        for nth in 0..side {
            self.what[begins + (side - 1) * across + nth] = what;
            self.what[begins + nth * across + side - 1] = what;
        }
    }

    fn part(&mut self, (at, size): ([i16; 2], [u8; 2]), motion: Motion, motions: &Motions) {
        // Most of what lies beside a part is one other part.
        let mut last = (None, false);
        self.each_side(at, size.map(usize::from), |edges, half, before| {
            let beside = motions.at(before.map(|at| 4 * at as i32));
            if beside != last.0 {
                let is_apart = |beside| motions.are_apart(motion, beside);
                last = (beside, beside.is_some_and(is_apart));
            }
            if last.1 {
                edges.strengths[half.side][half.square] |= A_LITTLE << half.up;
            }
        });
    }
}

impl Edges {
    /// Forgets the edges of another picture, for one of the given size.
    pub(crate) fn begin(&mut self, size: [i32; 2]) {
        self.size = size.map(|size| size as usize / 8);
        let len = self.size[0] * self.size[1];
        self.what.resize(4 * len, 0);
        for strengths in &mut self.strengths {
            strengths.clear();
            strengths.resize(len, 0);
        }
        for coarseness in &mut self.coarseness {
            coarseness.resize(len, 0);
        }
    }

    /// Learns how coarse the levels of a block are in both pictures.
    pub(crate) fn coarse(&mut self, square: Square, coarseness: [i8; 2]) {
        let across = self.size[0];
        let [column, row] = square.at.map(|at| at as usize / 8);
        let side = 1 << (square.size - 3);
        for (all, coarseness) in self.coarseness.iter_mut().zip(coarseness) {
            let rows = all[row * across..].chunks_mut(across);
            for row in rows.take(side) {
                row[column..column + side].fill(coarseness);
            }
        }
    }

    /// Leaves the edge above a row of samples as it is.
    pub(crate) fn cut(&mut self, down: usize) {
        let across = self.size[0];
        self.strengths[1][down / 8 * across..][..across].fill(0);
    }

    /// Calls `step` for each four samples of the left side of a rectangle and of its
    /// upper one, if they are smoothed: with which half of an edge they are, and with the
    /// column and the row of the square of four samples before it.
    #[inline(always)]
    fn each_side(
        &mut self,
        at: [i16; 2],
        size: [usize; 2],
        mut step: impl FnMut(&mut Self, Half, [usize; 2]),
    ) {
        let across = self.size[0];
        let is_edge = at.map(|at| at > 0 && at % 8 == 0);
        let [column, row] = at.map(|at| at as usize / 4);
        let half = |side: usize, [column, row]: [usize; 2]| Half {
            side,
            square: row / 2 * across + column / 2,
            up: [row, column][side] % 2 * 4,
        };
        if is_edge[0] {
            for row in row..row + size[1] / 4 {
                step(self, half(0, [column, row]), [column - 1, row]);
            }
        }
        if is_edge[1] {
            for column in column..column + size[0] / 4 {
                step(self, half(1, [column, row]), [column, row - 1]);
            }
        }
    }
}

#[cfg(test)]
mod tests;
