use super::{Part, Walk};
use crate::levels::LevelCoder;
use crate::sets::Kind;

const IS_TAKEN: u8 = 20;
const TAKES_ANOTHER: u8 = 21;
const HAS_BOTH: u8 = 22;
const IS_SECOND_LIST: u8 = 26;
const NUMBER: u8 = 27;
const IS_FAR: u8 = 31;
const IS_FARTHER: u8 = 34;
const IS_SECOND: u8 = 35;

/// A part this wide and high together is drawn from one picture alone.
const SMALLEST: u8 = 8 + 4;
const BOTH: u8 = 3;

impl<C: LevelCoder> Walk<'_, C> {
    /// Goes over the part number `at` of the tree, whose block was split `depth` times.
    #[inline(always)]
    pub(super) fn part(&mut self, at: usize, depth: u8) {
        let mut part = self.tree.parts[at];
        if self.coder.flag(IS_TAKEN, part.taken.is_some()) {
            part.taken = Some(self.taken(part.taken.unwrap_or_default()));
        } else {
            self.vectors(&mut part, depth);
        }
        self.tree.parts[at] = part;
    }

    /// Whose vectors a part takes.
    #[inline(always)]
    pub(super) fn taken(&mut self, number: u8) -> u8 {
        let most = self.rules.head.drawn.lenders as u32 - 1;
        if most == 0 || !self.coder.flag(TAKES_ANOTHER, number > 0) {
            return 0;
        }
        1 + self.count(most - 1, u32::from(number).wrapping_sub(1)) as u8
    }

    fn vectors(&mut self, part: &mut Part, depth: u8) {
        part.lists = if self.rules.head.kind == Kind::Both {
            self.lists(part, depth)
        } else {
            1
        };
        let drawn = &self.rules.head.drawn;
        for list in 0..2 {
            if part.lists >> list & 1 == 0 {
                continue;
            }
            if drawn.counts[list] > 1 {
                let most = drawn.counts[list] as u32 - 1;
                part.numbers[list] = self.number(most, u32::from(part.numbers[list])) as u8;
            }
            if !(list == 1 && part.lists == BOTH && drawn.foresees_second) {
                part.more[list] = self.vector(part.more[list]);
            }
            part.is_second[list] = self.coder.flag(IS_SECOND, part.is_second[list]);
        }
    }

    fn lists(&mut self, part: &Part, depth: u8) -> u8 {
        let may_be_both = part.size[0] + part.size[1] != SMALLEST;
        if may_be_both && self.coder.flag(HAS_BOTH + depth, part.lists == BOTH) {
            return BOTH;
        }
        1 + u8::from(self.coder.flag(IS_SECOND_LIST, part.lists == 2))
    }

    fn number(&mut self, most: u32, number: u32) -> u32 {
        let mut count = 0;
        while count < most.min(2) && self.coder.flag(NUMBER + count as u8, count < number) {
            count += 1;
        }
        if count == 2 {
            count += self.count(most - 2, number.wrapping_sub(2));
        }
        count
    }

    fn vector(&mut self, vector: [i16; 2]) -> [i16; 2] {
        let sizes = vector.map(|side| u32::from(side.unsigned_abs()));
        let is_far = sizes.map(|size| self.coder.flag(IS_FAR, size > 0));
        let mut is_farther = [false; 2];
        for side in 0..2 {
            is_farther[side] = is_far[side] && self.coder.flag(IS_FARTHER, sizes[side] > 1);
        }
        let mut read = [0; 2];
        for side in 0..2 {
            if !is_far[side] {
                continue;
            }
            let size = if is_farther[side] {
                2 + self.grown(1, sizes[side].wrapping_sub(2))
            } else {
                1
            };
            let is_back = self.bit(vector[side] < 0);
            read[side] = if is_back {
                (size as i16).wrapping_neg()
            } else {
                size as i16
            };
        }
        read
    }
}
