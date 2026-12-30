//! The trees of a picture, drawn as the film has them and made smaller.

use crate::coarser::coarser;
use crate::edges::Learn;
use crate::exact::{Exact, Ways};
use crate::left::{fit_chroma, settle};
use crate::levels::Levels;
use crate::moved::{From, Mover, Rect};
use crate::picture::Kept;
use crate::sets::Weight;
use crate::slice::Place;
use crate::tree::{Block, Node, Part, Tree};
use crate::vectors::{Motion, Vectors};

/// Where the trees of a picture are drawn.
#[derive(Default)]
pub(crate) struct Table {
    exact: Exact,
    mover: Mover,
}

/// Draws the trees of a slice and makes them smaller.
pub(crate) struct Draw<'a> {
    pub(crate) table: &'a mut Table,
    pub(crate) ways: Ways<'a>,
    /// What says where its parts come from.
    pub(crate) vectors: Vectors<'a>,
    /// The pictures of both lists it is drawn from.
    pub(crate) others: &'a [Vec<&'a Kept>; 2],
    pub(crate) kept: &'a mut Kept,
}

impl Draw<'_> {
    /// Goes on with the tree that lies at `place`.
    pub(crate) fn go_to(&mut self, place: Place) {
        self.ways.around = place.1;
        self.vectors.go_to(place);
    }

    /// Keeps where the parts of a block come from, for those after it.
    pub(crate) fn follow(&mut self, block: &Block, parts: &[Part]) {
        for part in parts.iter().enumerate() {
            self.motion(block, part);
        }
    }

    /// Says how coarse the levels of the blocks of a tree become.
    pub(crate) fn aim(&self, blocks: &mut [Block]) {
        aim(blocks, self.ways.together, self.ways.more);
    }

    /// Draws a tree and makes it smaller. `edges` learn of each part and each node of it.
    pub(crate) fn tree(&mut self, tree: &mut Tree, edges: &mut impl Learn) {
        self.aim(&mut tree.blocks);
        for block in &mut tree.blocks {
            let parts = &tree.parts[block.parts()];
            let nodes = &mut tree.nodes[block.nodes()];
            self.block((block, parts, nodes), &mut tree.levels, edges);
        }
    }

    /// Draws a block and makes it smaller.
    pub(crate) fn block(
        &mut self,
        (block, parts, nodes): (&mut Block, &[Part], &mut [Node]),
        levels: &mut Levels,
        edges: &mut impl Learn,
    ) {
        self.parts(block, parts, edges);
        if !block.has_levels {
            edges.square(block.square, false, [false; 2]);
            return;
        }
        fit_chroma(&self.ways, (block, nodes), levels);
        for node in nodes.iter_mut().filter(|node| !node.is_split) {
            let had = node.has[0];
            let both = (&mut *levels, &mut self.kept.both);
            self.table.exact.node(&self.ways, (block, node), both);
            let has = [had, node.has[0]];
            edges.square(node.square, block.is_alone, has);
        }
        settle(block, nodes, parts);
    }

    fn parts(&mut self, block: &Block, parts: &[Part], edges: &mut impl Learn) {
        for (nth, part) in parts.iter().enumerate() {
            let motion = self.motion(block, (nth, part));
            edges.part((part.at, part.size), motion, &self.kept.motions);
            self.part(part, motion);
        }
    }

    fn motion(&mut self, block: &Block, (nth, part): (usize, &Part)) -> Motion {
        let motion = self.vectors.of(&self.kept.motions, block, (nth, part));
        self.kept.motions.keep(part.at, part.size, motion);
        motion
    }

    fn part(&mut self, part: &Part, motion: Motion) {
        let place = Rect {
            at: part.at.map(|at| at as usize),
            size: part.size.map(usize::from),
        };
        let weights = self.weights(motion);
        let depth = self.ways.film.depth;
        for (nth, to) in self.kept.both.iter_mut().enumerate() {
            let from = [0, 1].map(|list| {
                motion.is_from(list).then(|| From {
                    plane: &self.others[list][motion.numbers[list] as usize].both[nth],
                    vector: motion.vectors[list],
                    weight: weights.map(|weights| weights[list]),
                })
            });
            self.table.mover.draw((to, place), from, depth);
        }
    }

    /// How much what a part is drawn from weighs, where that is not even.
    fn weights(&self, motion: Motion) -> Option<[Weight; 2]> {
        let weights = self.vectors.drawn.weights.as_ref()?;
        let weight = |list: usize| {
            let is_from = motion.is_from(list);
            is_from.then(|| weights[list][motion.numbers[list] as usize])
        };
        let both = [weight(0), weight(1)];
        if both.into_iter().flatten().all(Weight::is_even) {
            return None;
        }
        Some(both.map(|weight| weight.unwrap_or(Weight::of(0))))
    }
}

/// Says how coarse the levels of `blocks` become: those that tell it together come to
/// what the last of them is, since any may have levels once it is smaller.
fn aim(blocks: &mut [Block], together: u32, more: i32) {
    let square = |block: &Block| block.square.at.map(|at| at >> together);
    let mut after = None;
    for block in blocks.iter_mut().rev() {
        let here = square(block);
        let aim = after
            .filter(|(square, _)| *square == here)
            .map(|(_, aim)| aim);
        block.aim = aim.unwrap_or_else(|| coarser(block.coarseness, more));
        after = Some((here, block.aim));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tree::Square;

    #[test]
    fn blocks_that_tell_together_how_coarse_they_are_come_to_what_the_last_is() {
        let block = |at: [i16; 2], coarseness: i8| {
            let mut block = Block::default();
            block.square = Square {
                at,
                size: 3,
                depth: 0,
            };
            block.coarseness = coarseness;
            block
        };
        let mut blocks = [
            block([0, 0], 20),
            block([8, 0], 24),
            block([16, 0], 30),
            block([24, 0], 50),
        ];

        aim(&mut blocks, 4, 10);

        assert_eq!(blocks.map(|block| block.aim), [34, 34, 51, 51]);
    }
}
