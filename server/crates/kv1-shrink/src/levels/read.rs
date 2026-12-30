use super::shape::Shape;
use super::{Levels, PLACES, Which, beside};
use crate::code::{Code, Reader, States};

/// The state that foresees the next flag after one that was not set, four bits each.
pub(super) const CALMER: u32 = 0x3320;
/// How many levels of a group are told in several steps.
pub(super) const IN_STEPS: usize = 8;
/// How far apart the first level and the last of a group are at least for a sign of
/// it to be hidden.
pub(super) const FAR_APART: u32 = 4;

struct Reading<'a, 'b> {
    code: Code<'b>,
    states: &'a mut States,
    shape: &'a Shape,
    held: u64,
    was_deep: bool,
}

/// What is known of the levels of a group before their signs.
struct Sizes {
    count: usize,
    deep: u32,
    is_deeper: bool,
}

/// Reads the levels of one block to the end of `levels`.
#[inline(never)]
pub(crate) fn read(reader: &mut Reader, shape: &Shape, levels: &mut Levels) -> Which {
    let mark = levels.mark();
    let hides_signs = levels.hides_signs;
    let mut reading = Reading {
        code: reader.code,
        states: &mut reader.states,
        shape,
        held: 0,
        was_deep: false,
    };
    let (last, place) = reading.last();
    for number in (0..=last).rev() {
        let mask = reading.mask(number, (number == last).then_some(place));
        if mask == 0 {
            continue;
        }
        let sizes = reading.sizes(number, mask);
        let each = reading.levels(&sizes, hides_signs && is_far_apart(mask));
        levels.keep(number, mask, &each);
    }
    reader.code = reading.code;
    levels.since(mark)
}

/// Whether the levels of a group reach far enough for one sign to be hidden.
#[inline(always)]
pub(super) fn is_far_apart(mask: u32) -> bool {
    mask.leading_zeros() + mask.trailing_zeros() < 32 - FAR_APART
}

impl Reading<'_, '_> {
    #[inline(always)]
    fn flag(&mut self, at: u8) -> bool {
        self.code.flag(self.states, at)
    }

    /// The group and the place in it of the last level.
    #[inline(always)]
    fn last(&mut self) -> (usize, usize) {
        let [across, down] = self.shape.last;
        let prefixes = [self.prefix(across), self.prefix(down)];
        let mut ends = prefixes.map(|prefix| self.end(prefix));
        if self.shape.is_down {
            ends.swap(0, 1);
        }
        self.shape.place(ends)
    }

    #[inline(always)]
    fn prefix(&mut self, at: u8) -> u32 {
        let mut prefix = 0;
        while prefix < self.shape.last_longest
            && self.flag(at + (prefix >> self.shape.last_shift) as u8)
        {
            prefix += 1;
        }
        prefix
    }

    #[inline(always)]
    fn end(&mut self, prefix: u32) -> u32 {
        if prefix < 4 {
            return prefix;
        }
        let width = prefix / 2 - 1;
        ((2 + prefix % 2) << width) + self.code.plain(width)
    }

    /// Which places of the group number `number` hold a level, where the last of all
    /// may be known to be in it.
    #[inline(always)]
    fn mask(&mut self, number: usize, last: Option<usize>) -> u32 {
        let bits = self.shape.groups[number].bits;
        let beside = beside(self.held, bits);
        let is_told = last.is_none() && number > 0;
        if is_told && !self.flag(self.shape.holds + u8::from(beside > 0)) {
            return 0;
        }
        self.held |= bits[0];
        let states = &self.shape.is_level[usize::from(number > 0) << 2 | beside];
        let (from, mut mask) = last.map_or((PLACES, 0), |last| (last, 1));
        for at in states.get(1..from).unwrap_or_default().iter().rev() {
            mask = mask << 1 | u32::from(self.flag(*at));
        }
        if from == 0 {
            return mask;
        }
        let is_known = is_told && mask == 0;
        mask << 1 | u32::from(is_known || self.flag(states[0]))
    }

    #[inline(always)]
    fn sizes(&mut self, number: usize, mask: u32) -> Sizes {
        let count = mask.count_ones() as usize;
        let set = u8::from(number > 0 && self.shape.is_luma) << 1 | u8::from(self.was_deep);
        let states = self.shape.is_deep + set * 4;
        let mut deep = 0;
        let mut calm = 1;
        for nth in 0..count.min(IN_STEPS) {
            let is_deep = self.flag(states + calm as u8);
            deep |= u32::from(is_deep) << nth;
            calm = if is_deep { 0 } else { CALMER >> (4 * calm) & 3 };
        }
        self.was_deep = calm == 0;
        Sizes {
            count,
            deep,
            is_deeper: deep != 0 && self.flag(self.shape.is_deeper + set),
        }
    }

    #[inline(always)]
    fn levels(&mut self, sizes: &Sizes, hides_one: bool) -> [i16; PLACES] {
        let mut each = [0; PLACES];
        let told = sizes.count - usize::from(hides_one);
        let mut signs = self.code.plain(told as u32) << (PLACES - told);
        let mut sum = sizes.count as i32;
        let levels = &mut each[..sizes.count];
        if sizes.deep == 0 && sizes.count <= IN_STEPS {
            levels.fill(1);
        } else {
            sum = self.deep(sizes, levels);
        }
        signs |= u32::from(hides_one && sum & 1 == 1) << (PLACES - sizes.count);
        for level in levels {
            let is_under = -((signs >> (PLACES - 1) & 1) as i16);
            *level = (*level ^ is_under).wrapping_sub(is_under);
            signs <<= 1;
        }
        each
    }

    /// Reads how large the levels of a group are, and answers what they add up to.
    #[inline(always)]
    fn deep(&mut self, sizes: &Sizes, levels: &mut [i16]) -> i32 {
        let first = sizes.deep.trailing_zeros() as usize;
        let mut parts = 0;
        let mut sum = 0i32;
        for (nth, level) in levels.iter_mut().enumerate() {
            let (told, most) = match nth {
                _ if nth == first => (2 + u32::from(sizes.is_deeper), 3),
                IN_STEPS.. => (1, 1),
                _ => (1 + (sizes.deep >> nth & 1), 2),
            };
            let mut size = told;
            if told == most {
                size += self.rest(parts);
                parts = (parts + u32::from(size > 3 << parts)).min(4);
            }
            sum = sum.wrapping_add(size as i32);
            *level = size as i16;
        }
        sum
    }

    #[inline(always)]
    fn rest(&mut self, parts: u32) -> u32 {
        let mut prefix = 0;
        while prefix < 28 && self.code.bit() {
            prefix += 1;
        }
        if prefix <= 3 {
            return (prefix << parts) + self.code.plain(parts);
        }
        self.large(prefix - 3, parts)
    }

    #[inline(never)]
    fn large(&mut self, over: u32, parts: u32) -> u32 {
        let width = over + parts;
        let high = if width > 16 {
            self.code.plain(width - 16)
        } else {
            0
        };
        let low = self.code.plain(width.min(16));
        (((1 << over) + 2) << parts) + (high << 16 | low)
    }
}
