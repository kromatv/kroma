use crate::h264::code::DEEP;

/// The sorts of blocks, by what their levels are.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Sort {
    /// The even ones of a square that is drawn as a whole, and the others of its squares of
    /// four.
    Evens,
    Uneven,
    /// All of a square of four, or of eight.
    Four,
    Eight,
    ChromaEvens,
    Chroma,
}

/// Which states foresee the levels of a block, and how many it may have.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Shape {
    /// The state that foresees whether it has any. Those of squares of eight have.
    pub(crate) holds: usize,
    pub(super) is_level: usize,
    pub(super) is_last: usize,
    pub(super) sizes: usize,
    /// The first place and the last.
    pub(super) first: usize,
    pub(super) last: usize,
    /// How many levels above one tell their states apart.
    pub(super) most_deep: usize,
    pub(super) is_eight: bool,
}

const fn shape(nth: usize, first: usize, last: usize) -> Shape {
    const HOLDS: usize = 85;
    const FROM: [usize; 5] = [0, 15, 29, 44, 47];
    Shape {
        holds: HOLDS + 4 * nth,
        is_level: 105 + FROM[nth],
        is_last: 166 + FROM[nth],
        sizes: 227 + 10 * nth - nth / 4,
        first,
        last,
        most_deep: if nth == 3 { 3 } else { 4 },
        is_eight: false,
    }
}

const EVENS: Shape = shape(0, 0, 15);
const UNEVEN: Shape = shape(1, 1, 15);
const FOUR: Shape = shape(2, 0, 15);
const CHROMA_EVENS: Shape = shape(3, 0, 3);
const CHROMA: Shape = shape(4, 1, 15);
const EIGHT: Shape = Shape {
    holds: 0,
    is_level: DEEP + 3,
    is_last: DEEP + 18,
    sizes: DEEP + 27,
    first: 0,
    last: 63,
    most_deep: 4,
    is_eight: true,
};

impl Sort {
    pub(crate) const fn shape(self) -> &'static Shape {
        match self {
            Self::Evens => &EVENS,
            Self::Uneven => &UNEVEN,
            Self::Four => &FOUR,
            Self::Eight => &EIGHT,
            Self::ChromaEvens => &CHROMA_EVENS,
            Self::Chroma => &CHROMA,
        }
    }
}

/// How far the states are from the first that foresee, in a square of eight, whether a
/// place holds a level and whether that is the last.
const IN_EIGHTS: [[u8; 2]; 64] = {
    const IS_LEVEL: [u8; 64] = [
        0, 1, 2, 3, 4, 5, 5, 4, 4, 3, 3, 4, 4, 4, 5, 5, 4, 4, 4, 4, 3, 3, 6, 7, 7, 7, 8, 9, 10, 9,
        8, 7, 7, 6, 11, 12, 13, 11, 6, 7, 8, 9, 14, 10, 9, 8, 6, 11, 12, 13, 11, 6, 9, 14, 10, 9,
        11, 12, 13, 11, 14, 10, 12, 0,
    ];
    let mut both = [[0; 2]; 64];
    let mut at = 0;
    while at < 64 {
        let is_last = match at {
            0 => 0,
            1..16 => 1,
            16..32 => 2,
            32..40 => 3,
            40..48 => 4,
            _ => at / 4 - 7,
        };
        both[at] = [IS_LEVEL[at], is_last as u8];
        at += 1;
    }
    both
};

impl Shape {
    /// The states that foresee whether the place `at` holds a level, and whether that is
    /// the last.
    #[inline(always)]
    pub(super) fn at(&self, at: usize) -> [usize; 2] {
        let more = if self.is_eight {
            IN_EIGHTS[at & 63].map(usize::from)
        } else {
            [at - self.first; 2]
        };
        [self.is_level + more[0], self.is_last + more[1]]
    }
}

/// How many levels were one so far, and how many were more.
#[derive(Clone, Copy, Default)]
pub(super) struct Seen {
    ones: usize,
    more: usize,
}

impl Seen {
    /// The state that foresees whether the next is more than one, and the one that foresees
    /// by how much.
    #[inline(always)]
    pub(super) fn states(self, shape: &Shape) -> [usize; 2] {
        let is_more = if self.more > 0 {
            0
        } else {
            (1 + self.ones).min(4)
        };
        [
            shape.sizes + is_more,
            shape.sizes + 5 + self.more.min(shape.most_deep),
        ]
    }

    #[inline(always)]
    pub(super) fn learn(&mut self, is_more: bool) {
        self.ones += usize::from(!is_more);
        self.more += usize::from(is_more);
    }
}

/// Up to which size, less one, a level is told by flags a state foresees.
pub(super) const FORESEEN: u32 = 14;

#[cfg(test)]
mod tests;
