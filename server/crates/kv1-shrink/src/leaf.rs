//! Pictures no other is drawn from. What is lost in them is not handed on, so that they
//! are not drawn, but for the blocks drawn from what is beside them, and for what is
//! beside those: there it would grow from one block to the next.

use crate::coarser::{Coarser, Step};
use crate::draw::Draw;
use crate::edges::Learn;
use crate::exact::Ways;
use crate::left::{fit_chroma, settle};
use crate::levels::Levels;
use crate::sets::{Head, OfFilm};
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

/// Makes the trees of a slice smaller.
pub(crate) struct Leaf<'a> {
    draw: Draw<'a>,
    lending: &'a mut Lending,
    coarser: Coarser,
}

impl<'a> Leaf<'a> {
    pub(crate) fn new(draw: Draw<'a>, lending: &'a mut Lending, head: &Head) -> Self {
        let Ways { film, more, .. } = draw.ways;
        Self {
            coarser: Coarser::new(film.depth, head.shifts, more),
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
                coarsen(
                    (block, parts, nodes),
                    levels,
                    (&self.coarser, &self.draw.ways),
                );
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

fn unless_gone(level: i16, by: &Step) -> i16 {
    if by.of(level) == 0 { 0 } else { level }
}

/// Makes the levels of a block coarser as they are. Those of the chroma stay so, but
/// for the ones that would be gone.
fn coarsen(
    (block, parts, nodes): (&mut Block, &[Part], &mut [Node]),
    levels: &mut Levels,
    (by, ways): (&Coarser, &Ways),
) {
    if !block.has_levels {
        return;
    }
    let [luma, chromas @ ..] = by.of(block.coarseness);
    fit_chroma(ways, (block, nodes), levels);
    for node in nodes.iter_mut().filter(|node| !node.is_split) {
        node.coarsen(0, |level| luma.of(level), levels);
        node.coarsen(1, |level| unless_gone(level, &chromas[0]), levels);
        node.coarsen(2, |level| unless_gone(level, &chromas[1]), levels);
    }
    settle(block, nodes, parts);
}
