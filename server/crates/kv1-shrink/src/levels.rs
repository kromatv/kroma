//! The levels of the blocks of one tree. Only those that are not nothing are kept, by
//! groups of sixteen places.

mod read;
mod shape;
mod write;

use read::read;
pub(crate) use shape::{Order, Shape, Shapes};
use write::write;

use crate::code::{Coder, Reader, Writer};
use crate::lanes::Eight;

/// Goes over the levels of blocks too, to read them or to write them.
pub(crate) trait LevelCoder: Coder {
    /// The levels of a block of the given shape, those `which` among `levels`.
    fn levels(&mut self, shape: &Shape, levels: &mut Levels, which: Which) -> Which;
}

impl LevelCoder for Reader<'_> {
    fn levels(&mut self, shape: &Shape, levels: &mut Levels, _: Which) -> Which {
        read(self, shape, levels)
    }
}

impl LevelCoder for Writer {
    fn levels(&mut self, shape: &Shape, levels: &mut Levels, which: Which) -> Which {
        write(self, shape, (levels, which));
        which
    }
}

/// How many places a group has.
pub(crate) const PLACES: usize = 16;

// Every sample of a tree of 64 a side, once as it was and once as it becomes.
const ROOM: usize = 1 << 14;

/// The levels of sixteen places beside each other.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Group {
    /// Its number in the order the groups of its block are written in.
    pub(crate) number: u8,
    pub(crate) count: u8,
    /// Which of its places hold a level.
    pub(crate) mask: u16,
    /// Where its levels begin, that of the last place first.
    from: u32,
}

/// Some of the groups of a tree, one after another.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Which {
    from: u32,
    count: u32,
}

/// All the levels of a tree.
pub(crate) struct Levels {
    /// Whether the last sign of a group that reaches far is not told when read.
    pub(crate) hides_signs: bool,
    groups: Vec<Group>,
    each: Vec<i16>,
    len: usize,
}

/// Which of the groups at the right and below hold a level, a bit for each, where
/// those in `held` do.
#[inline(always)]
fn beside(held: u64, [_, right, below]: [u64; 3]) -> usize {
    usize::from(held & right != 0) | usize::from(held & below != 0) << 1
}

impl Which {
    pub(crate) fn len(self) -> usize {
        self.count as usize
    }

    pub(crate) fn is_none(self) -> bool {
        self.count == 0
    }
}

impl Levels {
    pub(crate) fn new() -> Self {
        Self {
            hides_signs: false,
            groups: Vec::new(),
            each: vec![0; ROOM],
            len: 0,
        }
    }

    pub(crate) fn clear(&mut self) {
        let Self { groups, len, .. } = self;
        groups.clear();
        *len = 0;
    }

    /// Where the next group comes to lie.
    pub(crate) fn mark(&self) -> usize {
        self.groups.len()
    }

    /// Keeps the group number `number` of a block of `shape`, whose levels lie in
    /// rows of `stride` from the first of `block` on, if it has any.
    #[inline(always)]
    pub(crate) fn gather(
        &mut self,
        (shape, number): (&Shape, usize),
        block: &[i16],
        stride: usize,
    ) {
        let row = |row: usize| Eight::four_at(block, row * stride);
        let half = |first: usize| row(first).woven_halves(row(first + 1))[0];
        let halves = [half(0), half(2)];
        let mut places = halves[0].told(halves[1]);
        if places == 0 {
            return;
        }
        let mut mask = 0u32;
        while places != 0 {
            mask |= 1 << shape.number_of_place(places.trailing_zeros() as usize);
            places &= places - 1;
        }
        let mut levels = [0; PLACES];
        let mut left = mask;
        for level in levels.iter_mut().take(mask.count_ones() as usize) {
            let place = left.ilog2() as usize;
            left ^= 1 << place;
            let (across, down) = shape.places[place];
            *level = block[usize::from(down) * stride + usize::from(across)];
        }
        self.keep(number, mask, &levels);
    }

    /// Keeps the levels of `group` that are left of `step`.
    #[inline(always)]
    pub(crate) fn coarsen(&mut self, group: Group, step: impl Fn(i16) -> i16) {
        let mut levels = [0; PLACES];
        let mut count = 0;
        let mut mask = 0;
        let mut left = u32::from(group.mask);
        for level in self.of(group) {
            let place = left.ilog2();
            left ^= 1 << place;
            let level = step(*level);
            levels[count] = level;
            count += usize::from(level != 0);
            mask |= u32::from(level != 0) << place;
        }
        if mask != 0 {
            self.keep(group.number.into(), mask, &levels);
        }
    }

    /// Puts what `step` makes of the levels of `group` where they lie in a block of
    /// `shape`, whose rows are `side` long in `block`.
    #[inline(always)]
    pub(crate) fn spread(
        &self,
        (shape, group): (&Shape, Group),
        (block, side): (&mut [i16], usize),
        mut step: impl FnMut(i16) -> i16,
    ) {
        self.visit((shape, group), side, |at, level| block[at] = step(level));
    }

    /// Calls `step` with each level of `group`, and where it lies in a block of `shape`
    /// whose rows are `side` long.
    #[inline(always)]
    pub(crate) fn visit(
        &self,
        (shape, group): (&Shape, Group),
        side: usize,
        mut step: impl FnMut(usize, i16),
    ) {
        let (column, row) = shape.group(group.number);
        let begins = 4 * (row * side + column);
        let mut left = u32::from(group.mask);
        for level in self.of(group) {
            let place = left.ilog2() as usize;
            left ^= 1 << place;
            let (across, down) = shape.places[place];
            step(
                begins + usize::from(down) * side + usize::from(across),
                *level,
            );
        }
    }

    /// The groups kept since `mark`.
    pub(crate) fn since(&self, mark: usize) -> Which {
        Which {
            from: mark as u32,
            count: (self.groups.len() - mark) as u32,
        }
    }

    /// Keeps the group number `number`, whose places in `mask` hold the first of
    /// `levels`.
    #[inline(always)]
    pub(crate) fn keep(&mut self, number: usize, mask: u32, levels: &[i16; PLACES]) {
        let count = mask.count_ones();
        self.groups.push(Group {
            number: number as u8,
            count: count as u8,
            mask: mask as u16,
            from: self.len as u32,
        });
        self.each[self.len..self.len + PLACES].copy_from_slice(levels);
        self.len += count as usize;
    }

    #[inline(always)]
    pub(crate) fn groups(&self, which: Which) -> &[Group] {
        let from = which.from as usize;
        self.groups
            .get(from..from + which.count as usize)
            .unwrap_or_default()
    }

    /// The group number `nth` of `which`.
    #[inline(always)]
    pub(crate) fn group(&self, which: Which, nth: usize) -> Group {
        self.groups[which.from as usize + nth]
    }

    #[inline(always)]
    pub(crate) fn of(&self, group: Group) -> &[i16] {
        let from = group.from as usize;
        &self.each[from..from + usize::from(group.count)]
    }
}

#[cfg(test)]
mod tests;
