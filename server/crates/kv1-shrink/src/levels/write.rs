use super::read::{CALMER, IN_STEPS};
use super::shape::Shape;
use super::{Group, Levels, PLACES, Which, beside};
use crate::code::{Said, States, Writer};

struct Writing<'a> {
    said: Said,
    states: &'a mut States,
    bytes: &'a mut Vec<u8>,
    shape: &'a Shape,
    held: u64,
    was_deep: bool,
}

/// Writes those `which` of `levels`, which are one block's. No sign is hidden.
#[inline(never)]
pub(crate) fn write(writer: &mut Writer, shape: &Shape, (levels, which): (&Levels, Which)) {
    let groups = levels.groups(which);
    let Some(last) = groups.first() else {
        return;
    };
    let mut writing = Writing {
        said: writer.said,
        states: &mut writer.states,
        bytes: &mut writer.bytes,
        shape,
        held: 0,
        was_deep: false,
    };
    writing.last(*last);
    let mut rest = groups;
    for number in (0..=last.number).rev() {
        let group = rest.first().filter(|group| group.number == number);
        writing.mask(
            (number, group.map_or(0, |group| u32::from(group.mask))),
            number == last.number,
        );
        if let Some(group) = group {
            writing.levels(number, levels.of(*group));
            rest = &rest[1..];
        }
    }
    writer.said = writing.said;
}

/// How far across or down the last level is, as it is told: a prefix, and how many bits
/// hold the rest.
fn end(at: u32) -> [u32; 3] {
    if at < 4 {
        return [at, 0, 0];
    }
    let width = at.ilog2() - 1;
    [2 * width + (at >> width), width, at & ((1 << width) - 1)]
}

impl Writing<'_> {
    #[inline(always)]
    fn flag(&mut self, at: u8, is_set: bool) {
        self.said.flag((self.states, self.bytes), at, is_set);
    }

    #[inline(always)]
    fn plain(&mut self, width: u32, number: u32) {
        self.said.plain(self.bytes, width, number);
    }

    fn last(&mut self, group: Group) {
        let (column, row) = self.shape.group(group.number);
        let place = self.shape.places[group.mask.ilog2() as usize];
        let mut ends = [
            4 * column as u32 + u32::from(place.0),
            4 * row as u32 + u32::from(place.1),
        ];
        if self.shape.is_down {
            ends.swap(0, 1);
        }
        let ends = ends.map(end);
        for (at, [prefix, ..]) in self.shape.last.into_iter().zip(ends) {
            self.prefix(at, prefix);
        }
        for [_, width, number] in ends {
            self.plain(width, number);
        }
    }

    fn prefix(&mut self, at: u8, prefix: u32) {
        let shift = self.shape.last_shift;
        for nth in 0..prefix {
            self.flag(at + (nth >> shift) as u8, true);
        }
        if prefix < self.shape.last_longest {
            self.flag(at + (prefix >> shift) as u8, false);
        }
    }

    /// Tells which places of a group hold a level, where that of the last of all is
    /// known.
    #[inline(always)]
    fn mask(&mut self, (number, mask): (u8, u32), is_last: bool) {
        let bits = self.shape.groups[usize::from(number)].bits;
        let beside = beside(self.held, bits);
        let is_told = !is_last && number > 0;
        if is_told {
            self.flag(self.shape.holds + u8::from(beside > 0), mask != 0);
            if mask == 0 {
                return;
            }
        }
        self.held |= bits[0];
        let states = &self.shape.is_level[usize::from(number > 0) << 2 | beside];
        let from = if is_last {
            mask.ilog2() as usize
        } else {
            PLACES
        };
        let to = usize::from(is_told && mask == 1);
        for (place, at) in states.iter().enumerate().take(from).skip(to).rev() {
            self.flag(*at, mask >> place & 1 == 1);
        }
    }

    #[inline(always)]
    fn levels(&mut self, number: u8, levels: &[i16]) {
        let set = u8::from(number > 0 && self.shape.is_luma) << 1 | u8::from(self.was_deep);
        let states = self.shape.is_deep + set * 4;
        let mut first = levels.len();
        let mut calm = 1;
        for (nth, level) in levels.iter().enumerate().take(IN_STEPS) {
            let is_deep = level.unsigned_abs() > 1;
            self.flag(states + calm as u8, is_deep);
            first = if is_deep { first.min(nth) } else { first };
            calm = if is_deep { 0 } else { CALMER >> (4 * calm) & 3 };
        }
        self.was_deep = calm == 0;
        if self.was_deep {
            self.flag(self.shape.is_deeper + set, levels[first].unsigned_abs() > 2);
        }
        let signs = levels
            .iter()
            .fold(0, |signs, level| signs << 1 | u32::from(*level < 0));
        self.plain(levels.len() as u32, signs);
        if self.was_deep || levels.len() > IN_STEPS {
            self.sizes(levels, first);
        }
    }

    #[inline(always)]
    fn sizes(&mut self, levels: &[i16], first: usize) {
        let mut parts = 0;
        for (nth, level) in levels.iter().enumerate() {
            let size = u32::from(level.unsigned_abs());
            let most = match nth {
                IN_STEPS.. => 1,
                _ if nth == first => 3,
                _ => 2,
            };
            if size >= most {
                self.rest(parts, size - most);
                parts = (parts + u32::from(size > 3 << parts)).min(4);
            }
        }
    }

    #[inline(always)]
    fn rest(&mut self, parts: u32, rest: u32) {
        let prefix = rest >> parts;
        if prefix < 3 {
            let ones = (2 << prefix) - 2;
            return self.plain(
                prefix + 1 + parts,
                ones << parts | (rest & ((1 << parts) - 1)),
            );
        }
        let over = (prefix - 2).ilog2();
        let ones = (16 << over) - 2;
        self.plain(4 + over, ones);
        self.plain(over + parts, rest - (((1 << over) + 2) << parts));
    }
}
