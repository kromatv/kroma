use super::{Block, Cut, Node, Walk};
use crate::levels::LevelCoder;

const COARSENESS: u8 = 9;
const IS_SPLIT: u8 = 37;
const HAS_LUMA: u8 = 40;
const HAS_CHROMA: u8 = 42;
const IS_PLAIN: u8 = 47;

/// How many values the coarseness of samples of eight bits has.
const COARSEST: i32 = 52;

impl<C: LevelCoder> Walk<'_, C> {
    /// Goes over the node `begins` is the beginning of and over those it is split
    /// into.
    pub(super) fn node(&mut self, block: &Block, begins: Node) {
        if C::READS {
            self.tree.next.node = self.tree.nodes.len();
            self.tree.nodes.push(begins);
        }
        let at = self.tree.next.node;
        self.tree.next.node += 1;
        let mut node = self.tree.nodes[at];
        node.is_split = self.is_node_split(block, &node);
        self.has_chroma(&mut node, begins.has);
        if node.is_split {
            self.tree.nodes[at] = node;
            for quarter in node.quarters() {
                self.node(block, quarter);
            }
            return;
        }
        node.has[0] = self.has_luma(block, &node);
        if node.has != [false; 3] {
            self.coarseness(block);
            self.levels(block, &mut node);
        }
        self.tree.nodes[at] = node;
    }

    #[inline(always)]
    fn has_luma(&mut self, block: &Block, node: &Node) -> bool {
        let is_whole = node.square.depth == 0;
        let is_told = block.is_alone || !is_whole || node.has[1] || node.has[2];
        !is_told || self.coder.flag(HAS_LUMA + u8::from(is_whole), node.has[0])
    }

    #[inline(always)]
    fn has_chroma(&mut self, node: &mut Node, had: [bool; 3]) {
        let is_told = node.square.size > 2;
        for plane in 1..3 {
            let has = node.has[plane];
            let state = HAS_CHROMA + node.square.depth;
            node.has[plane] = had[plane] && (!is_told || self.coder.flag(state, has));
        }
    }

    #[inline(always)]
    fn is_node_split(&mut self, block: &Block, node: &Node) -> bool {
        let film = self.rules.film;
        let [smallest, largest] = film.transforms;
        let (size, depth) = (u32::from(node.square.size), u32::from(node.square.depth));
        let is_whole = depth == 0;
        let is_cut = block.cut != Cut::Whole;
        let has_quarters = block.has_quarters();
        if size > largest || (has_quarters && is_whole) {
            return true;
        }
        let most = film.splits[usize::from(block.is_alone)] + u32::from(has_quarters);
        if size > smallest && depth < most {
            return self.coder.flag(IS_SPLIT + 5 - size as u8, node.is_split);
        }
        most == 0 && is_whole && is_cut
    }

    // How coarse the levels of the blocks that tell it together are, where they have
    // not told it.
    #[inline(always)]
    fn coarseness(&mut self, block: &Block) {
        if self.rules.pictures.varies.is_some() && !self.beside.is_told {
            self.beside.more = self.more_coarseness(i32::from(block.aim));
            self.beside.is_told = true;
        }
    }

    fn more_coarseness(&mut self, aim: i32) -> i32 {
        const FARTHEST: u32 = 5;
        let below = 6 * (self.rules.film.depth - 8);
        let values = COARSEST + below;
        let foreseen = self.beside.foreseen;
        let more = (aim - foreseen + values / 2).rem_euclid(values) - values / 2;
        let size = more.unsigned_abs();
        let mut read = 0;
        while read < FARTHEST
            && self
                .coder
                .flag(COARSENESS + u8::from(read > 0), read < size)
        {
            read += 1;
        }
        if read == FARTHEST {
            read += self.grown(0, size.wrapping_sub(FARTHEST));
        }
        let read = if read > 0 && self.bit(more < 0) {
            -(read as i32)
        } else {
            read as i32
        };
        (foreseen + read + below).rem_euclid(values) - below - foreseen
    }

    fn levels(&mut self, block: &Block, node: &mut Node) {
        for plane in 0..3 {
            let Some(size) = node.size_of(plane).filter(|_| node.has[plane]) else {
                continue;
            };
            let is_luma = plane == 0;
            if size == 2 && self.rules.pictures.skips_transforms {
                let state = IS_PLAIN + u8::from(!is_luma);
                node.is_plain[plane] = self.coder.flag(state, node.is_plain[plane]);
            }
            let order = block.order(is_luma, (size, node.square.at));
            let shape = self.rules.shapes.of(size, is_luma, order);
            node.levels[plane] =
                self.coder
                    .levels(shape, &mut self.tree.levels, node.levels[plane]);
        }
    }
}
