//! The trees of a picture drawn from others made smaller: its blocks are moved as the
//! film says, and their levels take back what the picture has drifted.

mod levels;
mod smallest;

use crate::coarser::{Coarser, Steps, coarser};
use crate::drift::{Plane, Rect, border, draw, near};
use crate::levels::{Levels, Shapes};
use crate::picture::Kept;
use crate::sets::OfFilm;
use crate::tree::{Block, Cut, Node, Part, Tree};
use crate::vectors::{Motion, Vectors};
use smallest::Manner;

/// What the trees of a slice are made smaller by.
#[derive(Clone, Copy)]
pub(crate) struct Means<'a> {
    pub(crate) film: &'a OfFilm,
    pub(crate) shapes: &'a Shapes,
    pub(crate) coarser: &'a Coarser,
}

/// Makes the trees of a slice smaller.
pub(crate) struct Follow<'a> {
    pub(crate) means: Means<'a>,
    pub(crate) vectors: Vectors<'a>,
    /// The pictures of both lists it is drawn from.
    pub(crate) others: &'a [Vec<&'a Kept>; 2],
    pub(crate) kept: &'a mut Kept,
}

/// A block of numbers `STEP` apart in a plane.
struct Spot<'a> {
    plane: &'a mut [i16],
    stride: usize,
    at: usize,
    side: usize,
}

/// Makes a tree smaller of a picture no other is drawn from: how far it drifts does
/// not matter to any.
pub(crate) fn coarsen(means: Means, tree: &mut Tree) {
    let Tree {
        blocks,
        parts,
        nodes,
        levels,
        ..
    } = tree;
    for block in blocks {
        block.aim = coarser(block.coarseness.into()) as i8;
        if !block.has_levels {
            continue;
        }
        let steps = means.coarser.of(block.is_alone, block.coarseness);
        let nodes = &mut nodes[block.nodes()];
        for node in nodes.iter_mut().filter(|node| !node.is_split) {
            coarsen_node(node, steps, levels);
        }
        settle(block, nodes, &parts[block.parts()]);
    }
}

fn coarsen_node(node: &mut Node, steps: &[Steps; 3], levels: &mut Levels) {
    for (plane, steps) in steps.iter().enumerate() {
        if !node.has[plane] || node.size_of(plane).is_none() {
            continue;
        }
        let mark = levels.mark();
        let which = node.levels[plane];
        for nth in 0..which.len() {
            levels.coarsen(levels.group(which, nth), |level| steps.alone.of(level));
        }
        node.has_left(plane, levels.since(mark));
    }
}

/// Says of a block what is left of its levels.
pub(crate) fn settle(block: &mut Block, nodes: &mut [Node], parts: &[Part]) {
    let mut had = Had::default();
    let mut has_any = false;
    for node in nodes.iter_mut().rev() {
        had.settle(node);
        has_any |= node.has != [false; 3];
    }
    if !block.is_alone && !has_any {
        block.has_levels = false;
        block.is_skipped = block.cut == Cut::Whole && parts[0].taken.is_some();
    }
}

/// How deep a block is split at most, and one more.
const DEEPEST: usize = 6;

/// Which planes of the chroma have levels among the nodes that were gone over, from
/// the last on.
#[derive(Default)]
struct Had {
    /// Those as deep as each depth, since the last one that was split there.
    below: [[bool; 2]; DEEPEST],
    /// The four smallest of the luma that tell the chroma together.
    together: [bool; 2],
}

impl Had {
    /// Has `node` say what those it is split into have, or those it is told with.
    fn settle(&mut self, node: &mut Node) {
        let depth = usize::from(node.square.depth);
        if node.is_split {
            let [first, second] = std::mem::take(&mut self.below[depth + 1]);
            node.has = [false, first, second];
        } else if node.square.size == 2 {
            if node.is_last() {
                self.together = [node.has[1], node.has[2]];
            }
            node.has = [node.has[0], self.together[0], self.together[1]];
        }
        let below = &mut self.below[depth];
        *below = [below[0] || node.has[1], below[1] || node.has[2]];
    }
}

impl Follow<'_> {
    pub(crate) fn tree(&mut self, tree: &mut Tree) {
        let Tree {
            blocks,
            parts,
            nodes,
            levels,
            ..
        } = tree;
        for block in blocks {
            block.aim = coarser(block.coarseness.into()) as i8;
            let parts = &parts[block.parts()];
            for (nth, part) in parts.iter().enumerate() {
                self.part(block, (nth, part));
            }
            if !block.has_levels {
                continue;
            }
            let nodes = &mut nodes[block.nodes()];
            for node in nodes.iter_mut().filter(|node| !node.is_split) {
                self.node(block, node, levels);
            }
            settle(block, nodes, parts);
        }
    }

    #[inline(never)]
    fn part(&mut self, block: &Block, (nth, part): (usize, &Part)) {
        let motion = self.vectors.of(&self.kept.motions, block, (nth, part));
        self.kept.motions.keep(part.at, part.size, motion);
        let [across, down] = part.at.map(|at| at as usize / 2);
        let [wide, high] = part.size.map(|size| usize::from(size) / 2);
        let luma = Rect {
            at: [across, down],
            size: [wide, high],
        };
        let chroma = Rect {
            at: [across, down / 2],
            size: [wide, high / 2],
        };
        self.moved([luma, chroma], motion);
        self.weighed([luma, chroma], motion);
    }

    #[inline(always)]
    fn moved(&mut self, [luma, chroma]: [Rect; 2], motion: Motion) {
        let [lumas, chromas] = &mut self.kept.drift;
        for list in 0..2 {
            if !motion.is_from(list) {
                continue;
            }
            let other = &self.others[list][motion.numbers[list] as usize].drift;
            let is_second = list == 1 && motion.is_from(0);
            let vector = motion.vectors[list].map(i32::from);
            let from = |times: i32| crate::drift::From {
                vector: vector.map(|side| side * times),
                is_second,
            };
            lumas.bring::<1>(&other[0], luma, from(2));
            chromas.bring::<2>(&other[1], chroma, from(1));
        }
    }

    fn weighed(&mut self, [luma, chroma]: [Rect; 2], motion: Motion) {
        let Some(weights) = &self.vectors.drawn.weights else {
            return;
        };
        let count = motion.lists.count_ones() as f32;
        let weight = |plane: usize| {
            let lists = (0..2).filter(|list| motion.is_from(*list));
            lists
                .map(|list| weights[list][motion.numbers[list] as usize][plane])
                .sum::<f32>()
                / count
        };
        let weights = [weight(0), weight(1), weight(2)];
        if weights != [1.0; 3] {
            let [lumas, chromas] = &mut self.kept.drift;
            lumas.weigh(luma, [weights[0]; 2]);
            chromas.weigh(chroma, [weights[1], weights[2]]);
        }
    }

    #[inline(never)]
    fn node(&mut self, block: &Block, node: &mut Node, levels: &mut Levels) {
        for plane in 0..3 {
            let Some(size) = node.size_of(plane) else {
                continue;
            };
            if block.is_alone {
                let mode = block.mode(plane == 0, node.square.at);
                self.drawn(mode, (plane, node.begins(plane)), size);
            }
            if node.has[plane] {
                self.levels(block, (node, plane, size), levels);
            }
        }
    }

    #[inline(always)]
    fn levels(
        &mut self,
        block: &Block,
        (node, plane, size): (&mut Node, usize, u32),
        levels: &mut Levels,
    ) {
        let means = self.means;
        let is_luma = plane == 0;
        let order = block.order(is_luma, (size, node.square.at));
        let shape = means.shapes.of(size, is_luma, order);
        let steps = &means.coarser.of(block.is_alone, block.coarseness)[plane];
        let mark = levels.mark();
        let which = node.levels[plane];
        let mut spot = spot(&mut self.kept.drift, (plane, node.begins(plane)), size);
        match (size, plane) {
            (2, _) => {
                let manner = Manner::of(block, node, plane);
                spot.smallest(
                    1 + usize::from(!is_luma),
                    (shape, steps, manner),
                    (levels, which),
                );
            }
            (_, 0) => spot.levels::<1>(shape, steps, (levels, which)),
            _ => spot.levels::<2>(shape, steps, (levels, which)),
        }
        node.has_left(plane, levels.since(mark));
    }

    /// Draws how far a block drifts that is drawn from its own picture.
    #[inline(never)]
    fn drawn(&mut self, mode: u8, (plane, begins): (usize, [i32; 2]), size: u32) {
        let shrunk = 1 + u32::from(plane > 0);
        let near = near(
            self.means.film,
            self.vectors.around,
            (begins, 1 << (size + shrunk - 1)),
        );
        let Spot {
            plane: all,
            stride,
            at,
            side,
        } = spot(&mut self.kept.drift, (plane, begins), size);
        if plane == 0 {
            let border = border::<1>(near, (all, stride, at), (side, shrunk, 0));
            draw::<1>((&border, mode), side, (all, stride, at));
        } else {
            let border = border::<2>(near, (all, stride, at), (side, shrunk, 0));
            draw::<2>((&border, mode), side, (all, stride, at));
        }
    }
}

/// Where a block of `1 << size` samples of a plane is in what has drifted. `begins` is
/// where the luma it goes with begins.
#[inline(always)]
fn spot(drift: &mut [Plane; 2], (plane, begins): (usize, [i32; 2]), size: u32) -> Spot<'_> {
    let [across, down] = begins.map(|begins| begins as usize / 2);
    let drift = &mut drift[usize::from(plane > 0)];
    let at = if plane == 0 {
        [across, down]
    } else {
        [across + plane - 1, down / 2]
    };
    Spot {
        at: drift.at(at),
        stride: drift.stride,
        plane: &mut drift.each,
        side: 1 << (size - 1),
    }
}
