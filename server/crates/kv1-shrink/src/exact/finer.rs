//! Blocks drawn from their own picture in one that is drawn from others. What the film
//! shows there is not known, but how far it drifted is, and that is drawn alone, as if
//! the film showed nothing. The planes hold it as those of half the size do, eight
//! times as large.

use super::drawn::{Edges, soften};
use super::piece::{Piece, Round};
use super::{Exact, Ways};
use crate::drift::draw;
use crate::lanes::Eight;
use crate::levels::{Levels, Which};
use crate::picture::Kept;
use crate::tree::{Block, Node, Square};

/// How many bits what drifted has more than a sample.
const FINER: i32 = 3;

impl Exact {
    /// Takes how far a square drifted that was followed at half the size, along the
    /// sides others are drawn from.
    pub(crate) fn borrow(&mut self, square: Square, kept: &Kept) {
        let [across, down] = square.at.map(|at| at as usize);
        let side = 1 << square.size;
        let [luma, chroma] = &kept.drift;
        let [lumas, first, second] = &mut self.is;
        luma.lend::<1>(0, (lumas, self.stride, [across, down]), side);
        for (nth, plane) in [first, second].into_iter().enumerate() {
            let to = (&mut plane[..], self.stride / 2, [across / 2, down / 2]);
            chroma.lend::<2>(nth, to, side / 2);
        }
    }

    /// Draws how far a plane of a node drifted from what is round it.
    pub(crate) fn lean<'a>(
        &mut self,
        ways: &Ways<'a>,
        (block, node, plane): (&Block, &Node, usize),
        kept: &mut Kept,
    ) -> Option<Piece<'a>> {
        let piece = self.piece(ways, (block, node), (plane, node.size_of(plane)?));
        let round = Round::of(ways, &piece, (block, node));
        let edges = Edges {
            straightens: false,
            ..round.edges
        };
        let mut border = round.border(&self.is[plane], &piece, 0);
        soften(&edges, &mut border);
        let place = (&mut self.is[plane][..], piece.stride, piece.at);
        if piece.side() > 16 {
            draw::<1, 32>((&border, edges.mode), piece.side(), place);
        } else {
            draw::<1, 16>((&border, edges.mode), piece.side(), place);
        }
        self.halve(&piece, kept);
        Some(piece)
    }

    /// Adds what the second of two sets of levels adds in place of the first, which is
    /// that of the film.
    pub(crate) fn turn(
        &mut self,
        (ways, piece): (&Ways, &Piece),
        (levels, [was, is]): (&Levels, [Which; 2]),
        kept: &mut Kept,
    ) {
        let side = piece.side();
        let [of_film, of_ours] = piece.scales();
        for group in levels.groups(is) {
            let block = (&mut self.coefficients[..], side);
            levels.spread((piece.shape, *group), block, |level| of_ours.of(level));
        }
        for group in levels.groups(was) {
            levels.visit((piece.shape, *group), side, |at, level| {
                let coefficient = &mut self.coefficients[at];
                *coefficient = coefficient.saturating_sub(of_film.of(level));
            });
        }
        let depth = piece.depth + FINER;
        self.turn_back(ways, &Piece { depth, ..*piece });
        self.clear(piece, (levels, was));
        self.clear(piece, (levels, is));
        let plane = &mut self.is[piece.plane];
        piece.each(|at, place| {
            let more = Eight::of_side(side, &self.more, at);
            let whole = Eight::of_side(side, plane, place).plus_held(more);
            whole.put_side(side, plane, place);
        });
        self.halve(piece, kept);
    }

    fn halve(&self, piece: &Piece, kept: &mut Kept) {
        let [across, down] = piece.begins.map(|begins| begins as usize / 2);
        let from = (&self.is[piece.plane][piece.at..], piece.stride);
        let [luma, chroma] = &mut kept.drift;
        if piece.plane == 0 {
            luma.halve::<1>(luma.at([across, down]), from, piece.side());
        } else {
            let at = chroma.at([across + piece.plane - 1, down / 2]);
            chroma.halve::<2>(at, from, piece.side());
        }
    }
}
