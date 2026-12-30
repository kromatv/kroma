//! What is added to blocks once they are drawn, and those drawn from their own picture,
//! to the last bit: as the film has them, and as they become.

mod angles;
mod border;
mod drawn;
mod halves;
mod piece;
mod scale;
mod turns;

pub(crate) use turns::Turns;

use crate::coarser::{Step, below, of_chroma, shift_for, step};
use crate::levels::{Levels, Shapes, Which};
use crate::picture::Both;
use crate::sets::OfFilm;
use crate::tree::{Around, Block, Node};
use drawn::draw;
use piece::{Piece, Round, add, gap, put};
use scale::quantised;

/// The most samples a block has.
const MOST: usize = 32 * 32;
type Samples = [i16; MOST];

/// Where the samples of a block are worked on.
pub(crate) struct Exact {
    /// Coefficients, which are nothing between two blocks.
    coefficients: Samples,
    drawn: Samples,
    /// What is added to what is drawn.
    more: Samples,
    /// What a transform has half done, and what it comes to.
    between: Samples,
    found: Samples,
}

/// What the trees of a slice are made smaller by.
#[derive(Clone, Copy)]
pub(crate) struct Ways<'a> {
    pub(crate) film: &'a OfFilm,
    pub(crate) shapes: &'a Shapes,
    pub(crate) turns: &'a Turns,
    /// How much coarser the levels of the luma and those of the chroma become, and how much
    /// coarser than the former the ones of each plane of the latter are in the film.
    pub(crate) more: [i32; 2],
    pub(crate) shifts: [i32; 2],
    pub(crate) around: Around,
    /// The size, as an exponent, of the squares whose blocks tell together how coarse
    /// they are.
    pub(crate) together: u32,
    /// Whether blocks drawn from other pictures make up for what was lost in those.
    pub(crate) makes_up: bool,
}

impl Ways<'_> {
    /// How many planes are drawn. The chroma is not where it stays as the film has it.
    pub(crate) fn planes(&self) -> usize {
        if self.more[1] == 0 { 1 } else { 3 }
    }

    /// How coarse the levels of a plane of `block` are, and how coarse they become.
    fn coarseness(&self, block: &Block, plane: usize) -> [i32; 2] {
        let both = [block.coarseness, block.aim].map(i32::from);
        let depth = self.film.depth;
        let Some(nth) = plane.checked_sub(1) else {
            return both.map(|both| both + below(depth));
        };
        let shift = self.shifts[nth];
        let shifts = [shift, shift_for(shift, self.more)];
        [0, 1].map(|nth| of_chroma(both[nth], shifts[nth], depth) + below(depth))
    }

    /// Makes the levels of a plane that stays as it is fit the step they come to have, where
    /// that is another one than in the film.
    pub(crate) fn fit(
        &self,
        plane: usize,
        (block, node): (&Block, &mut Node),
        levels: &mut Levels,
    ) {
        let [was, is] = self.coarseness(block, plane);
        if was != is && node.has[plane] {
            let by = Step::new([was, is].map(step));
            node.coarsen(plane, |level| by.of(level), levels);
        }
    }
}

impl Default for Exact {
    fn default() -> Self {
        Self {
            coefficients: [0; MOST],
            drawn: [0; MOST],
            more: [0; MOST],
            between: [0; MOST],
            found: [0; MOST],
        }
    }
}

impl Exact {
    /// Ends the planes of a node of `block` that are drawn in both pictures, and makes it
    /// smaller. A block that is drawn from other pictures is there already.
    pub(crate) fn node(
        &mut self,
        ways: &Ways,
        (block, node): (&Block, &mut Node),
        (levels, planes): (&mut Levels, &mut [Both; 3]),
    ) {
        let drawn = ways.planes();
        for (plane, both) in planes[..drawn].iter_mut().enumerate() {
            if block.is_alone || node.has[plane] {
                self.plane((ways, plane), (block, node), (levels, both));
            }
        }
        for plane in drawn..planes.len() {
            ways.fit(plane, (block, node), levels);
        }
    }

    fn plane(
        &mut self,
        (ways, plane): (&Ways, usize),
        (block, node): (&Block, &mut Node),
        (levels, both): (&mut Levels, &mut Both),
    ) {
        let Some(piece) = Piece::of((ways, plane), (block, node), &both[0]) else {
            return;
        };
        if block.is_alone {
            self.draw((ways, &piece), (block, node), both);
        }
        if node.has[plane] {
            self.add((ways, &piece, 0), (levels, node.levels[plane]), both);
        }
        if ways.makes_up || block.is_alone {
            let which = self.levels((ways, &piece), (levels, node.held(plane)), both);
            node.has_left(plane, which);
        } else {
            let by = Step::new(piece.coarseness.map(step));
            node.coarsen(plane, |level| by.of(level), levels);
        }
        let which = node.held(plane);
        if !which.is_none() {
            self.add((ways, &piece, 1), (levels, which), both);
        }
    }

    fn draw(&mut self, (ways, piece): (&Ways, &Piece), of: (&Block, &Node), both: &mut Both) {
        let round = Round::of(ways, piece, of);
        for plane in both {
            let mut border = round.border(&plane.each, piece);
            draw(&round.edges, &mut border, &mut self.drawn);
            put((&mut plane.each, piece), &self.drawn);
        }
    }

    /// Adds what levels `which` say, of the picture number `nth` of both.
    fn add(
        &mut self,
        (ways, piece, nth): (&Ways, &Piece, usize),
        (levels, which): (&Levels, Which),
        both: &mut Both,
    ) {
        let side = piece.side();
        let scale = piece.scales()[nth];
        let reach = piece.reach(levels.groups(which).iter());
        for group in levels.groups(which) {
            let block = (&mut self.coefficients[..], side);
            levels.spread((piece.shape, *group), block, |level| scale.of(level));
        }
        self.turn_back((ways, reach), piece);
        for group in levels.groups(which) {
            let block = (&mut self.coefficients[..], side);
            levels.spread((piece.shape, *group), block, |_| 0);
        }
        add((&mut both[nth].each, piece), &self.more);
    }

    /// Finds what the coefficients that are held add.
    fn turn_back(&mut self, (ways, reach): (&Ways, usize), piece: &Piece) {
        if piece.is_plain {
            let len = piece.side() * piece.side();
            scale::plain(&self.coefficients[..len], piece.depth, &mut self.more);
        } else {
            let turn = ways.turns.of(piece.size, piece.is_in_sines);
            let room = [&mut self.between, &mut self.more];
            turn.back((&self.coefficients, reach), piece.depth, room);
        }
    }

    /// Finds the levels that bring what a piece becomes to what it is in the film.
    fn levels(
        &mut self,
        (ways, piece): (&Ways, &Piece),
        (levels, had): (&mut Levels, Which),
        both: &Both,
    ) -> Which {
        let side = piece.side();
        let reach = piece.reach_left(levels, had);
        let farthest = gap(both, piece, &mut self.more);
        if f32::from(farthest) * side as f32 <= piece.step * 0.5 {
            return Which::default();
        }
        let found = &mut self.found;
        if piece.is_plain {
            found[..side * side].copy_from_slice(&self.more[..side * side]);
        } else {
            let turn = ways.turns.of(piece.size, piece.is_in_sines);
            turn.there(&self.more, reach, [&mut self.between, found]);
        }
        if quantised(found, (side, reach), (piece.step, piece.up)) {
            tell(levels, (piece, reach), found)
        } else {
            Which::default()
        }
    }
}

/// Adds what was `found` of the levels of a piece, all among the first `reach` across and
/// down.
fn tell(levels: &mut Levels, (piece, reach): (&Piece, usize), found: &Samples) -> Which {
    let mark = levels.mark();
    for number in (0..piece.shape.count_within(reach)).rev() {
        let (column, row) = piece.shape.group(number as u8);
        if column.max(row) < reach.div_ceil(4) {
            let from = &found[4 * (row * piece.side() + column)..];
            levels.gather((piece.shape, number), from, piece.side());
        }
    }
    levels.since(mark)
}

#[cfg(test)]
mod tests;
