use super::tables::{NEXT, RARE, START};

/// What each flag of a slice was so far, which tells how likely it is to be set. The
/// tables every step reads lie beside, for one address to reach them all.
#[derive(Clone)]
#[repr(C, align(64))]
pub(crate) struct States {
    each: [u8; 256],
    tables: Tables,
}

#[derive(Clone, Copy)]
#[repr(C)]
struct Tables {
    // How many bits a range is to be made longer by, for each eighth of it.
    shift: [u8; 64],
    next: [u8; 512],
    rare: [u8; 1024],
}

const TABLES: Tables = {
    let mut tables = Tables {
        shift: [6; 64],
        next: [0; 512],
        rare: [0; 1024],
    };
    let mut at = 1;
    while at < 64 {
        tables.shift[at] = (at as u8).leading_zeros() as u8 - 2;
        at += 1;
    }
    at = 0;
    while at < 256 {
        tables.next[at] = NEXT[at ^ (at >> 1 & 1)];
        at += 1;
    }
    at = 0;
    while at < 512 {
        tables.rare[at] = RARE[(at >> 3 << 2) | (at & 3)];
        at += 1;
    }
    tables
};

impl States {
    /// Those a slice begins with, by the number of its kind.
    pub(crate) fn new(kind: usize, coarseness: i32) -> Self {
        let coarseness = coarseness.clamp(0, 51);
        let mut each = [0; 256];
        for (state, start) in each.iter_mut().zip(START[kind]) {
            let slope = i32::from(start >> 4) * 5 - 45;
            let offset = i32::from(start & 15) * 8 - 16;
            let likely = (((slope * coarseness) >> 4) + offset).clamp(1, 126);
            *state = (likely.min(127 - likely) << 1 | likely >> 6) as u8;
        }
        Self {
            each,
            tables: TABLES,
        }
    }

    /// Goes on as `other` stands.
    pub(crate) fn follow(&mut self, other: &Self) {
        self.each = other.each;
    }

    /// The state at `at`, and how much of `range` its rarer value takes.
    #[inline(always)]
    pub(super) fn rare(&self, at: u8, range: u32) -> (u8, u32) {
        let state = self.each[usize::from(at)];
        let rare = self.tables.rare[usize::from(state) << 2 | (range >> 6 & 3) as usize];
        (state, u32::from(rare))
    }

    /// Learns that the flag at `at` had its rarer value or not.
    #[inline(always)]
    pub(super) fn learn(&mut self, at: u8, (state, is_rare): (u8, bool)) {
        self.each[usize::from(at)] =
            self.tables.next[usize::from(state) << 1 | usize::from(is_rare)];
    }

    /// How many bits `range` is to be made longer by.
    #[inline(always)]
    pub(super) fn shift(&self, range: u32) -> u32 {
        u32::from(self.tables.shift[(range >> 3 & 63) as usize])
    }
}
