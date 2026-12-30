//! Pictures drawn from nothing but themselves, drawn to the last bit but for the
//! smoothing of their edges: as the film has them, and as they become.

mod drawn;
mod finer;
mod halves;
mod piece;
mod scale;
mod turns;

pub(crate) use turns::Turns;

use crate::coarser::{below, coarser, of_chroma, step};
use crate::drift::Pair;
use crate::follow::settle;
use crate::lanes::Eight;
use crate::levels::{Levels, Shapes, Which};
use crate::picture::Kept;
use crate::sets::OfFilm;
use crate::tree::{Around, Block, Node, Tree};
use drawn::draw;
use piece::{Piece, Round, put};
use scale::quantised;

/// The most samples a block has.
const MOST: usize = 32 * 32;
type Samples = [i16; MOST];

/// How many samples a plane has after its last one, where eight are put at once.
const BEYOND: usize = 8;

/// Both pictures, plane by plane.
pub(crate) struct Exact {
    was: [Vec<i16>; 3],
    is: [Vec<i16>; 3],
    stride: usize,
    /// Coefficients, which are nothing between two blocks.
    coefficients: Samples,
    /// What is drawn, and what is added to it.
    drawn: [Samples; 2],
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
    /// How much coarser the levels of each plane of the chroma are.
    pub(crate) shifts: [i32; 2],
    pub(crate) around: Around,
    /// The size, as an exponent, of the squares whose blocks tell together how coarse
    /// they are.
    pub(crate) together: u32,
}

impl Ways<'_> {
    /// How coarse the levels of a plane are in a block that says `both` for all three.
    fn coarseness(&self, both: i8, plane: usize) -> i32 {
        let [both, depth] = [i32::from(both), self.film.depth];
        let told = match plane {
            0 => both,
            _ => of_chroma(both, self.shifts[plane - 1], depth),
        };
        told + below(depth)
    }
}

impl Exact {
    /// Room for pictures of `film`.
    pub(crate) fn new(film: &OfFilm) -> Self {
        let [across, down] = film.trees().map(|count| count << film.blocks[1]);
        let luma = across * down;
        let planes = || [luma, luma / 4, luma / 4].map(|len| vec![0; len + BEYOND]);
        Self {
            was: planes(),
            is: planes(),
            stride: across,
            coefficients: [0; MOST],
            drawn: [[0; MOST]; 2],
            more: [0; MOST],
            between: [0; MOST],
            found: [0; MOST],
        }
    }

    /// Draws a tree as it was and makes it smaller.
    pub(crate) fn tree(&mut self, ways: &Ways, tree: &mut Tree) {
        let Tree {
            blocks,
            parts,
            nodes,
            levels,
            ..
        } = tree;
        aim(blocks, ways.together);
        for block in blocks {
            let nodes = &mut nodes[block.nodes()];
            for node in nodes.iter_mut().filter(|node| !node.is_split) {
                self.node(ways, (block, node), levels);
            }
            settle(block, nodes, &parts[block.parts()]);
        }
    }

    /// Takes how far apart both pictures are.
    pub(crate) fn measure(&self, kept: &mut Kept) {
        let pair = |plane: usize| Pair {
            was: &self.was[plane],
            is: &self.is[plane],
            stride: self.stride >> usize::from(plane > 0),
        };
        kept.drift[0].measure::<1>(&pair(0), 0);
        for plane in 1..3 {
            kept.drift[1].measure::<2>(&pair(plane), plane - 1);
        }
    }

    fn node(&mut self, ways: &Ways, (block, node): (&Block, &mut Node), levels: &mut Levels) {
        for plane in 0..3 {
            let Some(size) = node.size_of(plane) else {
                continue;
            };
            let piece = self.piece(ways, (block, node), (plane, size));
            self.predict(ways, &piece, (block, node));
            if node.has[plane] {
                self.add((ways, &piece, 0), (levels, node.levels[plane]));
            }
            let has_any = self.end_film(&piece, node.has[plane]);
            let which = if has_any {
                self.levels(ways, &piece, levels)
            } else {
                Which::default()
            };
            if !which.is_none() {
                self.add((ways, &piece, 1), (levels, which));
            }
            self.end(&piece, !which.is_none());
            node.has_left(plane, which);
        }
    }

    fn piece<'a>(
        &self,
        ways: &Ways<'a>,
        (block, node): (&Block, &Node),
        (plane, size): (usize, u32),
    ) -> Piece<'a> {
        let is_luma = plane == 0;
        let halved = usize::from(!is_luma);
        let begins = node.begins(plane);
        let [across, down] = begins.map(|begins| begins as usize >> halved);
        let coarseness = [block.coarseness, block.aim].map(|both| ways.coarseness(both, plane));
        Piece {
            plane,
            size,
            at: down * (self.stride >> halved) + across,
            stride: self.stride >> halved,
            begins,
            shape: ways
                .shapes
                .of(size, is_luma, block.order(is_luma, (size, node.square.at))),
            coarseness,
            step: step(coarseness[1]),
            depth: ways.film.depth,
            is_plain: node.is_plain[plane],
            is_in_sines: is_luma && size == 2,
        }
    }

    fn predict(&mut self, ways: &Ways, piece: &Piece, (block, node): (&Block, &Node)) {
        let round = Round::of(ways, piece, (block, node));
        let middle = 1 << (piece.depth - 1);
        for (planes, drawn) in [&self.was, &self.is].into_iter().zip(&mut self.drawn) {
            let mut border = round.border(&planes[piece.plane], piece, middle);
            draw(&round.edges, &mut border, drawn);
        }
    }

    /// Finds what levels `which` add, as the film has them or as they become.
    fn add(
        &mut self,
        (ways, piece, nth): (&Ways, &Piece, usize),
        (levels, which): (&Levels, Which),
    ) {
        let side = piece.side();
        let scale = piece.scales()[nth];
        for group in levels.groups(which) {
            let block = (&mut self.coefficients[..], side);
            levels.spread((piece.shape, *group), block, |level| scale.of(level));
        }
        self.turn_back(ways, piece);
        self.clear(piece, (levels, which));
    }

    /// Leaves nothing where levels `which` were.
    fn clear(&mut self, piece: &Piece, (levels, which): (&Levels, Which)) {
        for group in levels.groups(which) {
            let block = (&mut self.coefficients[..], piece.side());
            levels.spread((piece.shape, *group), block, |_| 0);
        }
    }

    /// Finds what the coefficients that are held add.
    fn turn_back(&mut self, ways: &Ways, piece: &Piece) {
        if piece.is_plain {
            let side = piece.side();
            scale::plain(
                &self.coefficients[..side * side],
                piece.depth,
                &mut self.more,
            );
        } else {
            let turn = ways.turns.of(piece.size, piece.is_in_sines);
            let room = [&mut self.between, &mut self.more];
            turn.back(&self.coefficients, piece.depth, room);
        }
    }

    /// Draws a block as the film has it, keeps how far it is from what it is drawn
    /// from as it becomes, and answers whether that is enough for any level.
    fn end_film(&mut self, piece: &Piece, has_levels: bool) -> bool {
        let side = piece.side();
        put(
            (&mut self.was[piece.plane], piece),
            &self.drawn[0],
            has_levels.then_some(&self.more),
        );
        let mut farthest = Eight::all(0);
        piece.each(|at, place| {
            let was = Eight::of_side(side, &self.was[piece.plane], place);
            let more = was.minus(Eight::of_side(side, &self.drawn[1], at));
            farthest = farthest.most(more.size());
            more.put_side(side, &mut self.more, at);
        });
        let farthest = farthest.each().into_iter().max().unwrap_or_default();
        f32::from(farthest) * side as f32 > piece.step * 0.5
    }

    fn levels(&mut self, ways: &Ways, piece: &Piece, levels: &mut Levels) -> Which {
        let side = piece.side();
        let found = &mut self.found;
        if piece.is_plain {
            found[..side * side].copy_from_slice(&self.more[..side * side]);
        } else {
            let turn = ways.turns.of(piece.size, piece.is_in_sines);
            turn.there(&self.more, [&mut self.between, found]);
        }
        let mark = levels.mark();
        if quantised(&mut found[..side * side], piece.step) {
            for number in (0..piece.shape.count()).rev() {
                let (column, row) = piece.shape.group(number as u8);
                levels.gather(
                    (piece.shape, number),
                    &found[4 * (row * side + column)..],
                    side,
                );
            }
        }
        levels.since(mark)
    }

    fn end(&mut self, piece: &Piece, has_levels: bool) {
        put(
            (&mut self.is[piece.plane], piece),
            &self.drawn[1],
            has_levels.then_some(&self.more),
        );
    }
}

/// Says how coarse the levels of `blocks` become: those that tell it together come to
/// what the last of them is, since any may have levels once it is smaller.
fn aim(blocks: &mut [Block], together: u32) {
    let square = |block: &Block| block.square.at.map(|at| at >> together);
    let mut after = None;
    for block in blocks.iter_mut().rev() {
        let here = square(block);
        let aim = after
            .filter(|(square, _)| *square == here)
            .map(|(_, aim)| aim);
        block.aim = aim.unwrap_or_else(|| coarser(block.coarseness.into()) as i8);
        after = Some((here, block.aim));
    }
}

#[cfg(test)]
mod tests;
