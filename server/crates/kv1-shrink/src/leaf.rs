//! Pictures no other is drawn from. What is lost in them is not handed on, so that they
//! are not drawn, but for the blocks drawn from what is beside them, and for what is
//! beside those: there it would grow from one block to the next.

use crate::coarser::{Coarser, Step};
use crate::draw::Draw;
use crate::edges::Learn;
use crate::exact::Ways;
use crate::left::settle;
use crate::levels::Levels;
use crate::sets::OfFilm;
use crate::slice::{Change, Place};
use crate::tree::{Block, Node, Part, Square, Tree};
use crate::vectors::{Motion, Motions};

/// Which squares of eight samples a side of a picture others beside them are drawn
/// from.
#[derive(Default)]
pub(crate) struct Lending {
    size: [usize; 2],
    each: Vec<bool>,
}

impl Lending {
    /// Forgets another picture, for one of `film`.
    pub(crate) fn begin(&mut self, film: &OfFilm) {
        self.size = film.size.map(|size| size as usize / 8);
        self.each.clear();
        self.each.resize(self.size[0] * self.size[1], false);
    }

    /// Has what is at the left of a block and above it lend to it, as far as twice its
    /// side.
    fn lend_to(&mut self, square: Square) {
        let [across, down] = self.size;
        let [column, row] = square.at.map(|at| at as usize / 8);
        let far = 2 << (square.size - 3);
        let first = column.saturating_sub(1);
        if row > 0 {
            let above = (row - 1) * across;
            self.each[above + first..above + (column + far).min(across)].fill(true);
        }
        if column > 0 {
            for row in row..(row + far).min(down) {
                self.each[row * across + first] = true;
            }
        }
    }

    /// Whether any of a block is lent.
    fn lends(&self, square: Square) -> bool {
        let across = self.size[0];
        let [column, row] = square.at.map(|at| at as usize / 8);
        let side = 1 << (square.size - 3);
        let mut rows = self.each[row * across..].chunks(across).take(side);
        rows.any(|row| row[column..column + side].contains(&true))
    }
}

/// Makes the levels of blocks coarser that are not drawn.
struct Undrawn<'a> {
    ways: Ways<'a>,
    coarser: Coarser,
}

/// Makes the trees of a slice smaller.
pub(crate) struct Leaf<'a> {
    draw: Draw<'a>,
    lending: &'a mut Lending,
    undrawn: Undrawn<'a>,
}

impl<'a> Leaf<'a> {
    pub(crate) fn new(draw: Draw<'a>, lending: &'a mut Lending) -> Self {
        Self {
            undrawn: Undrawn::new(draw.ways),
            draw,
            lending,
        }
    }
}

impl Change for Leaf<'_> {
    fn ahead(&self) -> usize {
        self.draw.ways.film.trees()[0] + 1
    }

    fn see(&mut self, tree: &Tree, _: Place) {
        for block in tree.blocks.iter().filter(|block| block.is_alone) {
            self.lending.lend_to(block.square);
        }
    }

    fn change(&mut self, tree: &mut Tree, place: Place) {
        self.draw.go_to(place);
        self.draw.aim(&mut tree.blocks);
        let Tree {
            blocks,
            parts,
            nodes,
            levels,
            ..
        } = tree;
        for block in blocks {
            let parts = &parts[block.parts()];
            let nodes = &mut nodes[block.nodes()];
            if block.is_alone || self.lending.lends(block.square) {
                self.draw
                    .block((block, parts, nodes), levels, &mut Unsmoothed);
            } else {
                self.draw.follow(block, parts);
                self.undrawn.coarsen((block, parts, nodes), levels);
            }
        }
    }
}

/// The edges of a picture that is not smoothed here.
struct Unsmoothed;

impl Learn for Unsmoothed {
    fn square(&mut self, _: Square, _: bool, _: [bool; 2]) {}

    fn part(&mut self, _: ([i16; 2], [u8; 2]), _: Motion, _: &Motions) {}
}

impl<'a> Undrawn<'a> {
    fn new(ways: Ways<'a>) -> Self {
        let more = match ways.planes() {
            1 => [ways.more[0]; 2],
            _ => ways.more,
        };
        Self {
            coarser: Coarser::new(ways.film.depth, ways.shifts, more),
            ways,
        }
    }

    /// Makes the levels of a block coarser as they are. Where those of the chroma stay so,
    /// the ones that would be gone go all the same.
    fn coarsen(
        &self,
        (block, parts, nodes): (&mut Block, &[Part], &mut [Node]),
        levels: &mut Levels,
    ) {
        if !block.has_levels {
            return;
        }
        let steps = self.coarser.of(block.coarseness);
        let coarser = self.ways.planes();
        for node in nodes.iter_mut().filter(|node| !node.is_split) {
            for (plane, step) in steps.iter().enumerate() {
                if plane < coarser {
                    node.coarsen(plane, |level| step.of(level), levels);
                } else {
                    self.ways.fit(plane, (block, node), levels);
                    node.coarsen(plane, |level| unless_gone(level, step), levels);
                }
            }
        }
        settle(block, nodes, parts);
    }
}

fn unless_gone(level: i16, by: &Step) -> i16 {
    if by.of(level) == 0 { 0 } else { level }
}
