use super::border::{BORDER, Near, border, near};
use super::drawn::Edges;
use super::scale::Scale;
use super::{Samples, Ways};
use crate::coarser::{UP, UP_ALONE, below, step};
use crate::lanes::Eight;
use crate::levels::Shape;
use crate::picture::Both;
use crate::plane::Plane;
use crate::tree::{Block, Node};

/// What the luma of a node is.
pub(crate) struct Piece<'a> {
    /// Its size, as an exponent.
    pub(crate) size: u32,
    pub(super) at: usize,
    pub(super) stride: usize,
    pub(super) shape: &'a Shape,
    /// How coarse its levels are and become.
    pub(super) coarseness: [i32; 2],
    /// From one level to the next as they become, and up to which part of it one is made
    /// the lower of two.
    pub(super) step: f32,
    pub(super) up: f32,
    pub(super) depth: i32,
    /// Whether its levels are the samples themselves, or turned by sines.
    pub(super) is_plain: bool,
    pub(super) is_in_sines: bool,
}

impl<'a> Piece<'a> {
    pub(super) fn of(ways: &Ways<'a>, (block, node): (&Block, &Node), samples: &Plane) -> Self {
        let size = u32::from(node.square.size);
        let depth = ways.film.depth;
        let both = [block.coarseness, block.aim];
        let coarseness = both.map(|both| i32::from(both) + below(depth));
        let order = block.order(true, (size, node.square.at));
        Self {
            size,
            at: samples.at(node.square.at.map(|at| at as usize)),
            stride: samples.stride,
            shape: ways.shapes.of(size, true, order),
            coarseness,
            step: step(coarseness[1]),
            up: if block.is_alone { UP_ALONE } else { UP },
            depth,
            is_plain: node.is_plain[0],
            is_in_sines: size == 2 && block.is_alone,
        }
    }

    #[inline(always)]
    pub(super) fn side(&self) -> usize {
        1 << self.size
    }

    /// How levels become coefficients, as they are and as they become.
    pub(super) fn scales(&self) -> [Scale; 2] {
        self.coarseness
            .map(|coarseness| Scale::new(coarseness, self.depth, self.size))
    }

    /// Calls `step` for each eight samples of each row, or four where it has no more,
    /// with where they are in the block and in the plane.
    #[inline(always)]
    pub(super) fn each(&self, mut step: impl FnMut(usize, usize)) {
        let side = self.side();
        for row in 0..side {
            for across in (0..side).step_by(8) {
                step(row * side + across, self.at + row * self.stride + across);
            }
        }
    }
}

/// What a piece is drawn from, and how.
pub(super) struct Round {
    near: Near,
    pub(super) edges: Edges,
}

impl Round {
    pub(super) fn of(ways: &Ways, piece: &Piece, (block, node): (&Block, &Node)) -> Self {
        let square = (node.square.at.map(i32::from), 1 << piece.size);
        Self {
            near: near(ways.film, ways.around, square),
            edges: Edges {
                mode: block.mode(true, node.square.at),
                size: piece.size,
                depth: piece.depth,
                straightens: ways.film.straightens,
            },
        }
    }

    /// What is round a piece of `plane`, or the middle where none of it is there.
    pub(super) fn border(&self, plane: &[i16], piece: &Piece) -> [i16; BORDER] {
        let place = (plane, piece.stride, piece.at);
        border(self.near, place, (piece.side(), 1 << (piece.depth - 1)))
    }
}

/// Puts what is `drawn` of a piece where it belongs.
pub(super) fn put((plane, piece): (&mut [i16], &Piece), drawn: &Samples) {
    let side = piece.side();
    piece.each(|at, place| Eight::of_side(side, drawn, at).put_side(side, plane, place));
}

/// Adds `more` to a piece.
pub(super) fn add((plane, piece): (&mut [i16], &Piece), more: &Samples) {
    let side = piece.side();
    let least = Eight::all(0);
    let most = Eight::all((1 << piece.depth) - 1);
    piece.each(|at, place| {
        let more = Eight::of_side(side, more, at);
        let whole = Eight::of_side(side, plane, place).plus_held(more);
        whole.least(most).most(least).put_side(side, plane, place);
    });
}

/// Finds how far a piece of the second of `both` is from that of the first, and answers
/// how far the farthest sample is.
pub(super) fn gap(both: &Both, piece: &Piece, more: &mut Samples) -> i16 {
    let side = piece.side();
    let [was, is] = both.each_ref().map(|plane| &plane.each);
    let mut farthest = Eight::all(0);
    piece.each(|at, place| {
        let gap = Eight::of_side(side, was, place).minus(Eight::of_side(side, is, place));
        farthest = farthest.most(gap.size());
        gap.put_side(side, more, at);
    });
    farthest.each().into_iter().max().unwrap_or_default()
}
