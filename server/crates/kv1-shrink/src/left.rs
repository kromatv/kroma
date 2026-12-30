//! What a block still has once its levels were made coarser.

use crate::exact::Ways;
use crate::levels::Levels;
use crate::tree::{Block, Cut, Node, Part};

/// Makes levels of the chroma fit the step they come to have, where that is another one
/// than in the film: elsewhere they stay as they are.
pub(crate) fn fit_chroma(ways: &Ways, (block, nodes): (&Block, &mut [Node]), levels: &mut Levels) {
    for plane in 1..3 {
        let Some(step) = ways.chroma(block, plane) else {
            continue;
        };
        for node in nodes.iter_mut().filter(|node| !node.is_split) {
            node.coarsen(plane, |level| step.of(level), levels);
        }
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
