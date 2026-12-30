use super::Walk;
use super::near::{Of, at, at_quarter, beside};
use crate::h264::block::{Block, CHROMA, CHROMA_EVENS, EVENS, Face, PLACES};
use crate::h264::levels::{LevelCoder, Levels, Sort, Which};

const HOLDS: usize = 73;
const HOLDS_CHROMA: usize = 77;
const COARSENESS: usize = 60;
/// How many steps of coarseness there are.
const STEPS: i32 = 52;

impl<C: LevelCoder> Walk<'_, C> {
    /// Which parts of a square hold levels, and whether they are those of squares of
    /// eight.
    pub(super) fn held(&mut self, block: &mut Block) {
        if matches!(block.face, Face::Whole(_)) {
            return;
        }
        block.held = self.held_luma(block.held) | self.held_chroma(block.held >> 4);
        if block.is_alone() {
            return;
        }
        if block.held & 15 != 0 && block.moves.in_eights(self.rules.film.takes_corners) {
            self.eights(block);
        } else {
            block.is_in_eights = false;
        }
    }

    /// Which quarters of a square hold levels, a bit for each.
    fn held_luma(&mut self, told: u8) -> u8 {
        // Whether those at the left of each and above it hold none.
        let empty = |of: &Of| u8::from(of.is_there) * (!of.held & 15);
        let [left, above] = [empty(&self.near.left), empty(&self.near.above)];
        let mut held = 0;
        for quarter in 0..4 {
            let left = match quarter & 1 {
                0 => left >> (quarter + 1),
                _ => !held >> (quarter - 1),
            };
            let above = match quarter & 2 {
                0 => above >> (quarter + 2),
                _ => !held >> (quarter - 2),
            };
            let state = HOLDS + usize::from(left & 1) + 2 * usize::from(above & 1);
            held |= u8::from(self.coder.flag(state, told >> quarter & 1 == 1)) << quarter;
        }
        held
    }

    /// What the chroma of a square holds, above the bits of its quarters.
    fn held_chroma(&mut self, told: u8) -> u8 {
        let more = self.near.which(|of| of.held >> 4 != 0);
        if !self.coder.flag(HOLDS_CHROMA + more, told != 0) {
            return 0;
        }
        let more = self.near.which(|of| of.held >> 4 == 2);
        1 << 4 << u8::from(self.coder.flag(HOLDS_CHROMA + 4 + more, told == 2))
    }

    pub(super) fn coarseness(&mut self, block: &mut Block) -> Option<()> {
        let near = &mut self.near;
        if !block.tells_coarseness() {
            near.is_changed = false;
            block.coarseness = near.coarseness;
            return Some(());
        }
        let more = (block.coarseness - near.coarseness + STEPS / 2).rem_euclid(STEPS) - STEPS / 2;
        let told = if more > 0 { 2 * more - 1 } else { -2 * more };
        let mut read = 0;
        let mut state = COARSENESS + usize::from(near.is_changed);
        while self.coder.flag(state, read < told) {
            state = COARSENESS + 2 + usize::from(read > 0);
            read += 1;
            if read > STEPS + 1 {
                return None;
            }
        }
        near.is_changed = read > 0;
        let more = if read % 2 == 1 {
            (read + 1) / 2
        } else {
            -read / 2
        };
        near.coarseness = (near.coarseness + more).rem_euclid(STEPS);
        block.coarseness = near.coarseness;
        Some(())
    }

    pub(super) fn levels(&mut self, block: &mut Block, levels: &mut Levels) {
        if matches!(block.face, Face::Whole(_)) {
            let more = self.near.which(|of| of.evens & 1 == 1);
            self.block(block, levels, (Sort::Evens, EVENS, more));
        }
        let held = block.held;
        for quarter in (0..4).filter(|quarter| held >> quarter & 1 == 1) {
            if block.is_in_eights {
                self.eight(block, levels, quarter);
            } else {
                self.fours(block, levels, quarter);
            }
        }
        if block.held >> 4 != 0 {
            self.chroma(block, levels);
        }
    }

    fn eight(&mut self, block: &mut Block, levels: &mut Levels, quarter: usize) {
        let which = &mut block.levels[4 * quarter];
        *which = self.coder.levels(Sort::Eight.shape(), levels, *which);
        for place in &PLACES[4 * quarter..4 * quarter + 4] {
            self.near.grid.has[at(*place)] = 1;
        }
    }

    fn fours(&mut self, block: &mut Block, levels: &mut Levels, quarter: usize) {
        let sort = match block.face {
            Face::Whole(_) => Sort::Uneven,
            _ => Sort::Four,
        };
        let places = PLACES.into_iter().map(at).enumerate();
        for (nth, at) in places.skip(4 * quarter).take(4) {
            let more = beside(&self.near.grid.has, at, 5);
            self.near.grid.has[at] = u8::from(self.block(block, levels, (sort, nth, more)));
        }
    }

    fn chroma(&mut self, block: &mut Block, levels: &mut Levels) {
        for plane in 0..2 {
            let more = self.near.which(|of| of.evens >> (1 + plane) & 1 == 1);
            self.block(
                block,
                levels,
                (Sort::ChromaEvens, CHROMA_EVENS + plane, more),
            );
        }
        if block.held >> 4 == 1 {
            return;
        }
        for nth in 0..8 {
            let at = at_quarter([nth % 2, nth / 2 % 2]);
            let more = beside(&self.near.grid.has_chroma[nth / 4], at, 3);
            let has = self.block(block, levels, (Sort::Chroma, CHROMA + nth, more));
            self.near.grid.has_chroma[nth / 4][at] = u8::from(has);
        }
    }

    /// Whether a block has levels, and those it has.
    #[inline(always)]
    fn block(
        &mut self,
        block: &mut Block,
        levels: &mut Levels,
        (sort, nth, more): (Sort, usize, usize),
    ) -> bool {
        let which = &mut block.levels[nth];
        let shape = sort.shape();
        let has = self.coder.flag(shape.holds + more, !which.is_none());
        *which = if has {
            self.coder.levels(shape, levels, *which)
        } else {
            Which::default()
        };
        has
    }
}
