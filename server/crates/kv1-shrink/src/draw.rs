//! The trees of a picture, drawn as the film has them and made smaller.

use std::ops::Range;

use crate::coarser::coarser;
use crate::edges::Learn;
use crate::exact::{Exact, Ways};
use crate::left::settle;
use crate::levels::Levels;
use crate::moved::{Chroma, Filter, From, Luma, Mover, Rect};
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
    /// Where each part of a tree comes from, as far as that is known.
    motions: Vec<Motion>,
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
        self.table.motions.clear();
    }

    /// Finds where the parts of the next block come from.
    pub(crate) fn follow(&mut self, block: &Block, parts: &[Part]) {
        for (nth, part) in parts.iter().enumerate() {
            let motion = self.vectors.of(&self.kept.motions, block, (nth, part));
            self.kept.motions.keep(part.at, part.size, motion);
            self.table.motions.push(motion);
        }
    }

    /// Says how coarse the levels of the blocks of a tree become.
    pub(crate) fn aim(&self, blocks: &mut [Block]) {
        aim(blocks, self.ways.together, self.ways.more[0]);
    }

    /// Draws a tree and makes it smaller. `edges` learn of each part and each node of it.
    pub(crate) fn tree(&mut self, tree: &mut Tree, edges: &mut impl Learn) {
        self.aim(&mut tree.blocks);
        for block in &tree.blocks {
            let parts = &tree.parts[block.parts()];
            self.follow(block, parts);
            self.bring_near(&self.table.motions[block.parts()], parts);
        }
        for block in &mut tree.blocks {
            let parts = &tree.parts[block.parts()];
            let nodes = &mut tree.nodes[block.nodes()];
            self.block((block, parts, nodes), &mut tree.levels, edges);
        }
    }

    /// Has the processor bring what `parts` are drawn from near, which come from there by
    /// `motions`.
    fn bring_near(&self, motions: &[Motion], parts: &[Part]) {
        for (part, motion) in parts.iter().zip(motions) {
            self.bring_part_near(part, *motion);
        }
    }

    fn bring_part_near(&self, part: &Part, motion: Motion) {
        let place = Rect {
            at: part.at.map(|at| at as usize),
            size: part.size.map(usize::from),
        };
        for list in (0..2).filter(|list| motion.is_from(*list)) {
            let kept = &self.others[list][motion.numbers[list] as usize];
            let vector = motion.vectors[list].map(i32::from);
            for (nth, plane) in kept.planes[..self.ways.planes()].iter().enumerate() {
                let is_chroma = nth > 0;
                let (place, fine, before, more) = if is_chroma {
                    (place.halved(), 3, 1, 3)
                } else {
                    (place, 2, 3, 7)
                };
                let at = [0, 1].map(|side| place.at[side] as i32 + (vector[side] >> fine) - before);
                for plane in plane {
                    plane.soon(plane.near(at), place.size.map(|size| size + more));
                }
            }
        }
    }

    /// Draws a block that was followed, and makes it smaller.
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
        for node in nodes.iter_mut().filter(|node| !node.is_split) {
            let had = node.has[0];
            let samples = (&mut *levels, &mut self.kept.planes);
            self.table.exact.node(&self.ways, (block, node), samples);
            let has = [had, node.has[0]];
            edges.square(node.square, block.is_alone, has);
        }
        settle(block, nodes, parts);
    }

    fn parts(&mut self, block: &Block, parts: &[Part], edges: &mut impl Learn) {
        for (part, nth) in parts.iter().zip(block.parts()) {
            let motion = self.table.motions[nth];
            edges.part((part.at, part.size), motion, &self.kept.motions);
            self.part(part, motion);
        }
    }

    fn part(&mut self, part: &Part, motion: Motion) {
        let place = Rect {
            at: part.at.map(|at| at as usize),
            size: part.size.map(usize::from),
        };
        self.planes::<Luma>(0..1, place, motion);
        if self.ways.planes() == 1 {
            return;
        }
        if self.vectors.drawn.weights.is_none() {
            return self.planes::<Chroma>(1..3, place.halved(), motion);
        }
        for plane in 1..3 {
            self.planes::<Chroma>(plane..plane + 1, place.halved(), motion);
        }
    }

    /// Draws a part of some planes, which weigh as much as each other.
    fn planes<F: Filter>(&mut self, which: Range<usize>, place: Rect, motion: Motion) {
        let weights = self.weights(which.start, motion);
        let depth = self.ways.film.depth;
        let from = [0, 1].map(|list| {
            motion.is_from(list).then(|| {
                let planes = &self.others[list][motion.numbers[list] as usize].planes;
                From {
                    planes: planes[which.clone()].as_flattened(),
                    vector: motion.vectors[list],
                    weight: weights.map(|weights| weights[list]),
                }
            })
        });
        let to = self.kept.planes[which].as_flattened_mut();
        self.table.mover.draw::<F>((to, place), from, depth);
    }

    /// How much a plane of what a part is drawn from weighs, where that is not even.
    fn weights(&self, plane: usize, motion: Motion) -> Option<[Weight; 2]> {
        let weights = self.vectors.drawn.weights.as_ref()?;
        let weight = |list: usize| {
            let is_from = motion.is_from(list);
            is_from.then(|| weights[list][motion.numbers[list] as usize][plane])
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
