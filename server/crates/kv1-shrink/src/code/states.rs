use super::tables::{NEXT, RARE, START};

/// How many flags there may be.
const MANY: usize = 512;

/// What each flag of a slice was so far, which tells how likely it is to be set. The
/// tables every step reads lie beside, for one address to reach them all.
#[derive(Clone)]
#[repr(C, align(64))]
pub(crate) struct States {
    each: [u8; MANY],
    tables: Tables,
}

#[derive(Clone, Copy)]
#[repr(C)]
struct Tables {
    next: [u8; 512],
    // For each state, what the four parts of a range are to its rarer value.
    parts: [[u8; 8]; 256],
}

/// What a state makes of a range: how much of it the rarer value of the flag takes, and
/// how many bits that is to be made longer by.
#[derive(Clone, Copy)]
pub(super) struct Rare {
    pub(super) state: u8,
    pub(super) range: u32,
    pub(super) shift: u32,
}

const TABLES: Tables = {
    let mut tables = Tables {
        next: [0; 512],
        parts: [[0; 8]; 256],
    };
    let mut at = 0;
    while at < 256 {
        tables.next[at] = NEXT[at ^ (at >> 1 & 1)];
        at += 1;
    }
    at = 0;
    while at < 512 {
        let rare = RARE[(at >> 3 << 2) | (at & 3)];
        tables.parts[at / 4][at % 4 * 2] = rare;
        tables.parts[at / 4][at % 4 * 2 + 1] = rare.leading_zeros() as u8 + 1;
        at += 1;
    }
    tables
};

impl States {
    /// Those a slice begins with, by the number of its kind.
    pub(crate) fn new(kind: usize, coarseness: i32) -> Self {
        let coarseness = coarseness.clamp(0, 51);
        Self::of(START[kind].iter().map(|start| {
            let slope = i32::from(start >> 4) * 5 - 45;
            let offset = i32::from(start & 15) * 8 - 16;
            ((slope * coarseness) >> 4) + offset
        }))
    }

    /// Those of flags that are each as `likely` to be set as told, 126 at most.
    pub(crate) fn of(likely: impl Iterator<Item = i32>) -> Self {
        let mut each = [0; MANY];
        for (state, likely) in each.iter_mut().zip(likely) {
            let likely = likely.clamp(1, 126);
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

    /// What the state at `at` makes of `range`.
    #[inline(always)]
    pub(super) fn rare(&self, at: usize, range: u32) -> Rare {
        let state = self.each[at % MANY];
        let parts = u64::from_le_bytes(self.tables.parts[usize::from(state)]);
        let part = parts >> (range >> 2 & 48);
        Rare {
            state,
            range: (part & 255) as u32,
            shift: (part >> 8 & 255) as u32,
        }
    }

    /// Learns that the flag at `at` had its rarer value or not.
    #[inline(always)]
    pub(super) fn learn(&mut self, at: usize, (state, is_rare): (u8, bool)) {
        self.each[at % MANY] = self.tables.next[usize::from(state) << 1 | usize::from(is_rare)];
    }
}
