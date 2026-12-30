use super::{Block, Cut, Node, Square, Walk};
use crate::levels::LevelCoder;
use crate::sets::Kind;

const IS_SKIPPED: u8 = 6;
const IS_ALONE: u8 = 12;
const CUT: u8 = 13;
const IS_FORESEEN: u8 = 17;
const HAS_OWN_CHROMA: u8 = 18;
const HAS_LEVELS: u8 = 36;

/// The chroma's mode is that of the luma.
const AS_LUMA: u8 = 4;

impl<C: LevelCoder> Walk<'_, C> {
    pub(super) fn block(&mut self, square: Square) {
        let mut block = if C::READS {
            Block::new(square)
        } else {
            self.tree.blocks[self.tree.next.block]
        };
        self.tree.next.block += 1;
        if self.rules.head.kind != Kind::Alone {
            let state = IS_SKIPPED + self.beside.skipped(square);
            block.is_skipped = self.coder.flag(state, block.is_skipped);
        }
        self.beside.begin_block(square, block.is_skipped);
        if block.is_skipped {
            self.skipped(&mut block);
        } else {
            self.drawn(&mut block);
        }
        let coarseness = self.beside.end_block(square);
        if C::READS {
            block.coarseness = coarseness;
            self.tree.blocks.push(block);
        } else {
            self.tree.blocks[self.tree.next.block - 1].aim = coarseness;
        }
    }

    #[inline(always)]
    fn skipped(&mut self, block: &mut Block) {
        if C::READS {
            block.has_levels = false;
            self.tree.cut(block);
            self.beside.has_no_mode(block.square);
        }
        let part = block.parts().start;
        let taken = self.tree.parts[part].taken.unwrap_or_default();
        self.tree.parts[part].taken = Some(self.taken(taken));
    }

    fn drawn(&mut self, block: &mut Block) {
        block.is_alone =
            self.rules.head.kind == Kind::Alone || self.coder.flag(IS_ALONE, block.is_alone);
        if !block.is_alone || u32::from(block.square.size) == self.rules.film.blocks[0] {
            block.cut = self.cut(block);
        }
        if block.is_alone {
            self.modes(block);
        } else {
            self.moved(block);
        }
        if !block.has_levels {
            return;
        }
        if C::READS {
            let begins = self.tree.nodes.len();
            self.node(block, Node::of(block.square));
            block.has_nodes(begins, self.tree.nodes.len());
        } else {
            self.tree.next.node = block.nodes().start;
            self.node(block, Node::of(block.square));
        }
    }

    #[inline(always)]
    fn moved(&mut self, block: &mut Block) {
        if C::READS {
            self.tree.cut(block);
            self.beside.has_no_mode(block.square);
        }
        for part in block.parts() {
            self.part(part, block.square.depth);
        }
        let is_taken = self.tree.parts[block.parts().start].taken.is_some();
        if block.cut != Cut::Whole || !is_taken {
            block.has_levels = self.coder.flag(HAS_LEVELS, block.has_levels);
        }
    }

    fn cut(&mut self, block: &Block) -> Cut {
        let cut = block.cut;
        if self.coder.flag(CUT, cut == Cut::Whole) {
            return Cut::Whole;
        }
        if block.is_alone {
            return Cut::Quarters;
        }
        let is_across = self.coder.flag(CUT + 1, cut.is_across());
        if u32::from(block.square.size) > self.rules.film.blocks[0] {
            return self.cut_larger(cut, is_across);
        }
        let may_be_quarters = !is_across && block.square.size > 3;
        if may_be_quarters && !self.coder.flag(CUT + 2, cut == Cut::Down) {
            return Cut::Quarters;
        }
        Cut::half(is_across)
    }

    fn cut_larger(&mut self, cut: Cut, is_across: bool) -> Cut {
        if !self.rules.film.cuts_unevenly || self.coder.flag(CUT + 3, cut.is_half()) {
            return Cut::half(is_across);
        }
        let is_far = self.bit(matches!(cut, Cut::Low | Cut::Right));
        Cut::uneven([is_across, is_far])
    }

    fn modes(&mut self, block: &mut Block) {
        let count = if block.cut == Cut::Quarters { 4 } else { 1 };
        let told = &mut block.told;
        for is_foreseen in &mut told.is_foreseen[..count] {
            *is_foreseen = self.coder.flag(IS_FORESEEN, *is_foreseen);
        }
        for (which, is_foreseen) in told.which[..count].iter_mut().zip(told.is_foreseen) {
            let number = u32::from(*which);
            *which = if is_foreseen {
                self.count(2, number)
            } else {
                self.coder.plain(5, number)
            } as u8;
        }
        told.chroma = if self.coder.flag(HAS_OWN_CHROMA, told.chroma != AS_LUMA) {
            self.coder.plain(2, u32::from(told.chroma)) as u8
        } else {
            AS_LUMA
        };
        if C::READS {
            self.learn_modes(block);
        }
    }

    fn learn_modes(&mut self, block: &mut Block) {
        if block.cut == Cut::Quarters {
            for (nth, quarter) in block.square.quarters().into_iter().enumerate() {
                block.modes[nth] = self.mode(block, (nth, quarter));
            }
        } else {
            block.modes = [self.mode(block, (0, block.square)); 4];
        }
        const OWN: [u8; 4] = [0, 26, 10, 1];
        const INSTEAD: u8 = 34;
        let luma = block.modes[0];
        block.chroma_mode = match OWN.get(usize::from(block.told.chroma)) {
            None => luma,
            Some(own) if *own == luma => INSTEAD,
            Some(own) => *own,
        };
    }

    fn mode(&mut self, block: &Block, (nth, square): (usize, Square)) -> u8 {
        let mut likely = self.beside.likely_modes(square);
        let mut mode = block.told.which[nth];
        if block.told.is_foreseen[nth] {
            mode = likely[usize::from(mode)];
        } else {
            likely.sort_unstable();
            for likely in likely {
                mode += u8::from(mode >= likely);
            }
        }
        self.beside.has_mode(square, mode);
        mode
    }
}
