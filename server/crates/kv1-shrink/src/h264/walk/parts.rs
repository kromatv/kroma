use super::Walk;
use super::near::{WIDE_QUARTERS, at, at_quarter, beside};
use crate::h264::block::{Block, Cut, Moves, PLACES, Part, begin};
use crate::h264::levels::LevelCoder;

const IS_LATER: usize = 54;
const FURTHER: [usize; 2] = [40, 47];
const CHROMA_WAY: usize = 64;
const IS_FORESEEN: usize = 68;

/// Up to how far a vector is from the foreseen one that is told by flags a state foresees.
const NEAR: u32 = 9;

impl<C: LevelCoder> Walk<'_, C> {
    /// Where the parts of a square that move on their own come from.
    pub(super) fn parts(&mut self, block: &mut Block) -> Option<()> {
        for list in 0..2 {
            self.numbers(block, list)?;
        }
        for list in 0..2 {
            for (from, side, cut) in block.moves.cuts() {
                self.vectors(block, list, cut.parts(from, side))?;
            }
        }
        Some(())
    }

    /// How far the vectors of some parts are from the foreseen ones, in one list.
    #[inline(always)]
    fn vectors(
        &mut self,
        block: &mut Block,
        list: usize,
        mut parts: impl Iterator<Item = Part>,
    ) -> Option<()> {
        parts.try_for_each(|part| {
            if block.moves.quarters[part.quarter()].lists >> list & 1 == 1 {
                let further = &mut block.further[list][part.at[0] + 4 * part.at[1]];
                *further = self.further(list, part, *further)?;
            }
            Some(())
        })
    }

    fn numbers(&mut self, block: &mut Block, list: usize) -> Option<()> {
        let count = self.rules.head.counts[list];
        if count < 2 {
            return Some(());
        }
        for part in block.moves.cut.parts([0; 2], 4) {
            let quarter = block.moves.quarters[part.quarter()];
            if quarter.lists >> list & 1 == 0 {
                continue;
            }
            let number = self.number((list, part), quarter.numbers[list]);
            if usize::from(number) >= count {
                return None;
            }
            for nth in (0..4).filter(|nth| part.holds(begin(*nth))) {
                block.moves.quarters[nth].numbers[list] = number;
            }
        }
        Some(())
    }

    /// The number of the picture a part is drawn from.
    fn number(&mut self, (list, part): (usize, Part), number: u8) -> u8 {
        const MOST: u8 = 32;
        let begins = at_quarter(part.at.map(|at| at / 2));
        let mut state = beside(&self.near.grid.is_later[list], begins, WIDE_QUARTERS);
        let mut read = 0;
        while read < MOST && self.coder.flag(IS_LATER + state, read < number) {
            read += 1;
            state = (state >> 2) + 4;
        }
        let [wide, high] = part.size.map(|size| size / 2);
        for row in self.near.grid.is_later[list][begins..]
            .chunks_mut(WIDE_QUARTERS)
            .take(high)
        {
            row[..wide].fill(u8::from(read > 0));
        }
        read
    }

    fn further(&mut self, list: usize, part: Part, further: [i16; 2]) -> Option<[i16; 2]> {
        let grid = &self.near.grid.further[list];
        let [left, above] = [1, 5].map(|back| grid[at(part.at) - back]);
        let mut read = [0; 2];
        for (side, first) in FURTHER.into_iter().enumerate() {
            let sum = left[side] + above[side];
            let state = usize::from(sum > 2) + usize::from(sum > 32);
            read[side] = self.side((first, state), further[side])?;
        }
        const ENOUGH: u16 = 64;
        let kept = read.map(|side: i16| side.unsigned_abs().min(ENOUGH) as u8);
        let grid = &mut self.near.grid.further[list];
        for row in 0..part.size[1] {
            let from = at([part.at[0], part.at[1] + row]);
            grid[from..from + part.size[0]].fill(kept);
        }
        Some(read)
    }

    fn side(&mut self, (first, state): (usize, usize), side: i16) -> Option<i16> {
        let size = u32::from(side.unsigned_abs());
        if !self.coder.flag(first + state, size > 0) {
            return Some(0);
        }
        let mut read = 1;
        while read < NEAR
            && self
                .coder
                .flag(first + (2 + read as usize).min(6), read < size)
        {
            read += 1;
        }
        if read == NEAR {
            read = self.far(size)?;
        }
        let read = i16::try_from(read).ok()?;
        let is_below = self.coder.plain(1, u32::from(side < 0)) == 1;
        Some(if is_below { -read } else { read })
    }

    /// The size of a side that is not near, which no state foresees.
    fn far(&mut self, size: u32) -> Option<u32> {
        const LONGEST: u32 = 13;
        let mut read = NEAR;
        let mut width = 3;
        while self.coder.plain(1, u32::from(size >= read + (1 << width))) == 1 {
            read += 1 << width;
            width += 1;
            if width > LONGEST {
                return None;
            }
        }
        let rest = size.wrapping_sub(read) & ((1 << width) - 1);
        Some(read + self.coder.plain(width, rest))
    }

    /// Which way each small square is drawn from those round it.
    pub(super) fn small(&mut self, block: &mut Block) {
        let step = if block.is_in_eights { 4 } else { 1 };
        for [across, down] in PLACES.into_iter().step_by(step) {
            let way = &mut block.ways[across + 4 * down];
            let told = way.unwrap_or(0);
            if self.coder.flag(IS_FORESEEN, way.is_none()) {
                *way = None;
                continue;
            }
            let bits = (0..3).map(|nth| {
                let is_set = self.coder.flag(IS_FORESEEN + 1, told >> nth & 1 == 1);
                u8::from(is_set) << nth
            });
            *way = Some(bits.sum());
        }
    }

    pub(super) fn chroma_way(&mut self, block: &mut Block) {
        let mut state = self.near.count(|of| of.has_chroma_way);
        let mut read = 0;
        while read < 3 && self.coder.flag(CHROMA_WAY + state, read < block.chroma_way) {
            read += 1;
            state = 3;
        }
        block.chroma_way = read;
    }
}

impl Moves {
    /// Whether no part that moves on its own is smaller than a square of eight.
    pub(super) fn in_eights(&self, takes_corners: bool) -> bool {
        let is_foreseen = |lists: u8| lists == 0;
        self.quarters
            .iter()
            .all(|of| of.cut == Cut::Whole && (takes_corners || !is_foreseen(of.lists)))
    }
}

#[cfg(test)]
mod tests;
