//! Pictures no other is drawn from. What is lost in them is not handed on, so that they
//! are not drawn, but for the trees where a block is drawn from what is beside it: there
//! it would grow from one block to the next.

use crate::coarser::{Coarser, Step, coarser};
use crate::draw::Draw;
use crate::edges::Learn;
use crate::exact::Ways;
use crate::left::{fit_chroma, settle};
use crate::sets::{Head, OfFilm};
use crate::slice::{Change, Place};
use crate::tree::{Square, Tree};
use crate::vectors::{Motion, Motions};

/// Which trees of a picture are drawn.
#[derive(Default)]
pub(crate) struct Drawn {
    across: usize,
    each: Vec<bool>,
}

impl Drawn {
    /// Forgets another picture, for one of `film`.
    pub(crate) fn begin(&mut self, film: &OfFilm) {
        let [across, down] = film.trees();
        self.across = across;
        self.each.clear();
        self.each.resize(across * down, false);
    }

    /// Has a tree drawn, and those `around` it.
    fn add(&mut self, ([column, row], around): Place) {
        let at = row * self.across + column;
        self.each[at] = true;
        let beside = [
            (around.left, 1),
            (around.above_right, self.across.saturating_sub(1)),
            (around.above, self.across),
            (around.above_left, self.across + 1),
        ];
        for (_, back) in beside.into_iter().filter(|(is_there, _)| *is_there) {
            self.each[at - back] = true;
        }
    }

    fn holds(&self, [column, row]: [usize; 2]) -> bool {
        self.each[row * self.across + column]
    }
}

/// Makes the trees of a slice smaller.
pub(crate) struct Leaf<'a> {
    draw: Draw<'a>,
    drawn: &'a mut Drawn,
    coarser: Coarser,
}

impl<'a> Leaf<'a> {
    pub(crate) fn new(draw: Draw<'a>, drawn: &'a mut Drawn, head: &Head) -> Self {
        let Ways { film, more, .. } = draw.ways;
        Self {
            coarser: Coarser::new(film.depth, head.shifts, more),
            draw,
            drawn,
        }
    }
}

impl Change for Leaf<'_> {
    fn ahead(&self) -> usize {
        self.drawn.across + 1
    }

    fn see(&mut self, tree: &Tree, place: Place) {
        if tree.blocks.iter().any(|block| block.is_alone) {
            self.drawn.add(place);
        }
    }

    fn change(&mut self, tree: &mut Tree, place: Place) {
        self.draw.go_to(place);
        if self.drawn.holds(place.0) {
            self.draw.tree(tree, &mut Unsmoothed);
        } else {
            self.draw.follow(tree);
            coarsen(tree, &self.coarser, &self.draw.ways);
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

/// Makes the levels of a tree coarser as they are. Those of the chroma stay so, but
/// for the ones that would be gone.
fn coarsen(tree: &mut Tree, by: &Coarser, ways: &Ways) {
    let Tree {
        blocks,
        parts,
        nodes,
        levels,
        ..
    } = tree;
    for block in blocks {
        block.aim = coarser(block.coarseness, ways.more);
        if !block.has_levels {
            continue;
        }
        let [luma, chromas @ ..] = by.of(block.coarseness);
        let nodes = &mut nodes[block.nodes()];
        fit_chroma(ways, (block, nodes), levels);
        for node in nodes.iter_mut().filter(|node| !node.is_split) {
            node.coarsen(0, |level| luma.of(level), levels);
            node.coarsen(1, |level| unless_gone(level, &chromas[0]), levels);
            node.coarsen(2, |level| unless_gone(level, &chromas[1]), levels);
        }
        settle(block, nodes, &parts[block.parts()]);
    }
}
