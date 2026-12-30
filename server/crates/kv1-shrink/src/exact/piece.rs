use super::drawn::Edges;
use super::scale::Scale;
use super::{Samples, Ways};
use crate::drift::{BORDER, Near, border, near};
use crate::lanes::Eight;
use crate::levels::Shape;
use crate::tree::{Block, Node};

/// What one plane of a node is.
pub(crate) struct Piece<'a> {
    pub(super) plane: usize,
    /// Its size, as an exponent.
    pub(crate) size: u32,
    pub(super) at: usize,
    pub(super) stride: usize,
    /// Where the luma it goes with begins.
    pub(super) begins: [i32; 2],
    pub(super) shape: &'a Shape,
    /// How coarse its levels are and become.
    pub(super) coarseness: [i32; 2],
    /// From one level to the next as they become.
    pub(super) step: f32,
    pub(super) depth: i32,
    /// Whether its levels are the samples themselves, or turned by sines.
    pub(super) is_plain: bool,
    pub(super) is_in_sines: bool,
}

impl Piece<'_> {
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
        let is_luma = piece.plane == 0;
        let side = 1 << (piece.size + u32::from(!is_luma));
        Self {
            near: near(ways.film, ways.around, (piece.begins, side)),
            edges: Edges {
                mode: block.mode(is_luma, node.square.at),
                size: piece.size,
                is_luma,
                depth: piece.depth,
                straightens: ways.film.straightens,
            },
        }
    }

    /// What is round a piece of `plane`, or `nothing` where none of it is there.
    pub(super) fn border(&self, plane: &[i16], piece: &Piece, nothing: i16) -> [i16; BORDER] {
        let shrunk = u32::from(!self.edges.is_luma);
        let place = (plane, piece.stride, piece.at);
        border::<1>(self.near, place, (piece.side(), shrunk, nothing))
    }
}

/// Puts what is drawn of a piece, with `more` added, where it belongs.
pub(super) fn put((plane, piece): (&mut [i16], &Piece), drawn: &Samples, more: Option<&Samples>) {
    let side = piece.side();
    let least = Eight::all(0);
    let most = Eight::all((1 << piece.depth) - 1);
    piece.each(|at, place| {
        let drawn = Eight::of_side(side, drawn, at);
        let whole = more.map_or(drawn, |more| {
            let more = Eight::of_side(side, more, at);
            drawn.plus_held(more).least(most).most(least)
        });
        whole.put_side(side, plane, place);
    });
}
