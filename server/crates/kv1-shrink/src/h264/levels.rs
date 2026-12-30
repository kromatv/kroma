//! The levels of the blocks of one square. Only those that are not nothing are kept.

mod read;
mod shape;
mod write;

pub(crate) use shape::{Shape, Sort};

use crate::code::{Coder, Reader, Writer};

/// How many levels a square has at most, those that were and those that are to be.
const ROOM: usize = 1024;

/// Some of the levels of a square, one after another.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Which {
    from: u16,
    count: u16,
}

#[derive(Clone)]
pub(crate) struct Levels {
    /// Where each lies in the order its block is told in, and the levels.
    places: [u8; ROOM],
    each: [i16; ROOM],
    len: usize,
}

/// Goes over the levels of blocks too, to read them or to write them.
pub(crate) trait LevelCoder: Coder {
    /// The levels of a block of `shape`, those `which` among `levels`. There is at least
    /// one.
    fn levels(&mut self, shape: &Shape, levels: &mut Levels, which: Which) -> Which;
}

impl LevelCoder for Reader<'_> {
    #[inline(always)]
    fn levels(&mut self, shape: &Shape, levels: &mut Levels, _: Which) -> Which {
        read::read(self, shape, levels)
    }
}

impl LevelCoder for Writer {
    #[inline(always)]
    fn levels(&mut self, shape: &Shape, levels: &mut Levels, which: Which) -> Which {
        write::write(self, shape, levels.of(which));
        which
    }
}

impl Which {
    pub(crate) fn is_none(self) -> bool {
        self.count == 0
    }
}

impl Levels {
    pub(crate) fn new() -> Self {
        Self {
            places: [0; ROOM],
            each: [0; ROOM],
            len: 0,
        }
    }

    pub(crate) fn clear(&mut self) {
        self.len = 0;
    }

    /// The places of some levels, in order, and the levels.
    #[inline(always)]
    pub(crate) fn of(&self, which: Which) -> (&[u8], &[i16]) {
        let [from, count] = [which.from, which.count].map(usize::from);
        let from = from.min(ROOM - 64);
        let count = count.min(64);
        (
            &self.places[from..from + count],
            &self.each[from..from + count],
        )
    }

    /// Tells the levels of a block, those at the places whose bit is set in `told`.
    #[inline(always)]
    pub(crate) fn tell(&mut self, mut told: u64, level: impl Fn(usize) -> i16) -> Which {
        let (places, each) = self.room();
        let mut count = 0;
        while told != 0 {
            let place = told.trailing_zeros() as usize;
            told &= told - 1;
            places[count & 63] = place as u8;
            each[count & 63] = level(place);
            count += 1;
        }
        self.take(count)
    }

    /// Makes some levels others, and forgets those that are nothing then.
    #[inline(always)]
    pub(crate) fn coarsen(&mut self, which: Which, by: impl Fn(i16) -> i16) -> Which {
        let from = usize::from(which.from).min(ROOM - 64);
        let mut count = 0;
        for at in from..from + usize::from(which.count).min(64) {
            let level = by(self.each[at]);
            self.places[from + count] = self.places[at];
            self.each[from + count] = level;
            count += usize::from(level != 0);
        }
        Which {
            count: count as u16,
            ..which
        }
    }

    /// Room for the next 64 levels and their places.
    #[inline(always)]
    fn room(&mut self) -> (&mut [u8; 64], &mut [i16; 64]) {
        let from = self.len.min(ROOM - 64);
        let places = self.places[from..].first_chunk_mut();
        let each = self.each[from..].first_chunk_mut();
        places.zip(each).unwrap_or_else(|| unreachable!())
    }

    /// Takes the first `count` levels that were put into the room for the next.
    #[inline(always)]
    fn take(&mut self, count: usize) -> Which {
        let from = self.len.min(ROOM - 64);
        self.len = from + count;
        Which {
            from: from as u16,
            count: count as u16,
        }
    }
}

#[cfg(test)]
mod tests;
