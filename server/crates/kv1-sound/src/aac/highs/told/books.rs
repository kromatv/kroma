use std::sync::LazyLock;

use crate::aac::books::Codes;
use crate::aac::highs::tables::{
    COARSE, COARSE_BY_TIME, COARSE_SIDE, COARSE_SIDE_BY_TIME, LOUD, LOUD_BY_TIME, NOISE_BY_TIME,
    NOISE_SIDE_BY_TIME, SIDE, SIDE_BY_TIME,
};
use crate::bits::Bits;

/// What a level says: how loud it is, or how far two channels are to a side.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Kind {
    Loud,
    Side,
}

/// The codes that the changes of a level are read by.
pub(super) struct Steps {
    by_time: &'static Changes,
    by_band: &'static Changes,
    /// How many bits the first level takes where it is told whole.
    first: usize,
    /// How much each step is worth.
    worth: i32,
}

type Changes = LazyLock<(Codes, i32)>;

macro_rules! changes {
    ($($name:ident = $table:ident),+ $(,)?) => {
        $(static $name: Changes = LazyLock::new(|| changes(&$table));)+
    };
}

changes! {
    BY_TIME = LOUD_BY_TIME,
    BY_BAND = LOUD,
    SIDE_IN_TIME = SIDE_BY_TIME,
    SIDE_BY_BAND = SIDE,
    COARSE_IN_TIME = COARSE_BY_TIME,
    COARSE_BY_BAND = COARSE,
    COARSE_SIDE_IN_TIME = COARSE_SIDE_BY_TIME,
    COARSE_SIDE_BY_BAND = COARSE_SIDE,
    NOISE_IN_TIME = NOISE_BY_TIME,
    NOISE_SIDE_IN_TIME = NOISE_SIDE_BY_TIME,
}

// The codes, and how many of them stand for a fall.
fn changes(codes: &[(u8, u32)]) -> (Codes, i32) {
    (Codes::of(codes), codes.len() as i32 / 2)
}

fn next((codes, falls): &(Codes, i32), bits: &mut Bits<'_>) -> i32 {
    codes.next(bits) as i32 - falls
}

impl Steps {
    pub(super) fn of_loudness(kind: Kind, is_coarse: bool) -> Self {
        let (by_time, by_band, first) = match (kind, is_coarse) {
            (Kind::Loud, false) => (&BY_TIME, &BY_BAND, 7),
            (Kind::Loud, true) => (&COARSE_IN_TIME, &COARSE_BY_BAND, 6),
            (Kind::Side, false) => (&SIDE_IN_TIME, &SIDE_BY_BAND, 6),
            (Kind::Side, true) => (&COARSE_SIDE_IN_TIME, &COARSE_SIDE_BY_BAND, 5),
        };
        Self {
            by_time,
            by_band,
            first,
            worth: kind.worth(),
        }
    }

    pub(super) fn of_noise(kind: Kind) -> Self {
        let (by_time, by_band) = match kind {
            Kind::Loud => (&NOISE_IN_TIME, &COARSE_BY_BAND),
            Kind::Side => (&NOISE_SIDE_IN_TIME, &COARSE_SIDE_BY_BAND),
        };
        Self {
            by_time,
            by_band,
            first: 5,
            worth: kind.worth(),
        }
    }

    /// Levels that are each told by what they were.
    pub(super) fn by_time(&self, bits: &mut Bits<'_>, before: &[i32]) -> Vec<i32> {
        let each = before.iter();
        each.map(|level| level + self.worth * next(self.by_time, bits))
            .collect()
    }

    /// `count` levels that are each told by the one under it.
    pub(super) fn by_band(&self, bits: &mut Bits<'_>, count: usize) -> Vec<i32> {
        let mut level = self.worth * bits.take(self.first) as i32;
        let mut levels = vec![level];
        for _ in 1..count {
            level += self.worth * next(self.by_band, bits);
            levels.push(level);
        }
        levels
    }
}

impl Kind {
    // The side goes by two steps at once.
    fn worth(self) -> i32 {
        if matches!(self, Self::Side) { 2 } else { 1 }
    }
}
