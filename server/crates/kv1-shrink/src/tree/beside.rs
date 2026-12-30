use super::{Around, Square};

/// The mode of what is not drawn from its own picture.
const FLAT: u8 = 1;
const WAS_SKIPPED: u8 = 4;
/// The smallest square of which a depth is kept, and of which a mode is.
const EIGHT: u8 = 3;
const FOUR: u8 = 2;

/// What is remembered of the blocks above one and at its left.
#[derive(Clone, Debug)]
pub(crate) struct Beside {
    mask: usize,
    around: Around,
    // The depth of a block, and whether it was skipped.
    above: Vec<u8>,
    left: [u8; 8],
    coarse_above: [u8; 8],
    coarse_left: [u8; 8],
    modes_above: [u8; 16],
    modes_left: [u8; 16],
    last: i32,
    /// How coarse the levels of the blocks that tell it together are foreseen to be,
    /// and how far from it they are.
    pub(super) foreseen: i32,
    pub(super) more: i32,
    pub(super) is_told: bool,
}

// Puts `value` at `1 << count` places.
#[inline(always)]
fn lay(places: &mut [u8], (at, count): (usize, u8), value: u8) {
    match count {
        0 => places[at] = value,
        1 => places[at..at + 2].copy_from_slice(&[value; 2]),
        2 => places[at..at + 4].copy_from_slice(&[value; 4]),
        3 => places[at..at + 8].copy_from_slice(&[value; 8]),
        _ => places[at..at + 16].copy_from_slice(&[value; 16]),
    }
}

impl Beside {
    /// For pictures `across` samples wide whose trees are `1 << size` samples a side.
    pub(crate) fn new(across: usize, size: u32) -> Self {
        Self {
            mask: (1 << size) - 1,
            around: Around::default(),
            above: vec![0; across / 8 + 8],
            left: [0; 8],
            coarse_above: [0; 8],
            coarse_left: [0; 8],
            modes_above: [0; 16],
            modes_left: [0; 16],
            last: 0,
            foreseen: 0,
            more: 0,
            is_told: false,
        }
    }

    /// Begins a slice, or a row of one that is apart from the others.
    pub(crate) fn begin(&mut self, coarseness: i32) {
        self.last = coarseness;
        self.foreseen = coarseness;
        self.more = 0;
    }

    pub(super) fn around(&mut self, around: Around) {
        self.around = around;
    }

    #[inline(always)]
    fn inside(&self, square: Square) -> [usize; 2] {
        square.at.map(|at| at as usize & self.mask)
    }

    #[inline(always)]
    fn both(&self, square: Square) -> [u8; 2] {
        let [across, down] = self.inside(square);
        [
            if across > 0 || self.around.left {
                self.left[down / 8]
            } else {
                0
            },
            if down > 0 || self.around.above {
                self.above[square.at[0] as usize / 8]
            } else {
                0
            },
        ]
    }

    /// How many of the two blocks beside `square` are smaller than it.
    #[inline(always)]
    pub(super) fn smaller(&self, square: Square) -> u8 {
        let [left, above] = self.both(square);
        u8::from(left & 3 > square.depth) + u8::from(above & 3 > square.depth)
    }

    /// How many of the two blocks beside `square` were skipped.
    #[inline(always)]
    pub(super) fn skipped(&self, square: Square) -> u8 {
        let [left, above] = self.both(square);
        left / WAS_SKIPPED + above / WAS_SKIPPED
    }

    #[inline(always)]
    pub(super) fn begin_block(&mut self, square: Square, is_skipped: bool) {
        let [_, down] = self.inside(square);
        let what = square.depth | if is_skipped { WAS_SKIPPED } else { 0 };
        let count = square.size - EIGHT;
        lay(&mut self.above, (square.at[0] as usize / 8, count), what);
        lay(&mut self.left, (down / 8, count), what);
    }

    /// Answers how coarse the levels of the block are.
    #[inline(always)]
    pub(super) fn end_block(&mut self, square: Square) -> i8 {
        let [across, down] = self.inside(square);
        let coarseness = (self.foreseen + self.more) as i8;
        let count = square.size - EIGHT;
        lay(
            &mut self.coarse_above,
            (across / 8, count),
            coarseness as u8,
        );
        lay(&mut self.coarse_left, (down / 8, count), coarseness as u8);
        self.last = i32::from(coarseness);
        coarseness
    }

    /// Begins the blocks that tell together how coarse they are.
    pub(super) fn begin_group(&mut self, square: Square) {
        let [across, down] = self.inside(square);
        let kept = |is_near: bool, kept: u8| {
            if is_near {
                i32::from(kept as i8)
            } else {
                self.last
            }
        };
        let left = kept(across > 0, self.coarse_left[down / 8]);
        let above = kept(down > 0, self.coarse_above[across / 8]);
        self.foreseen = (left + above + 1) >> 1;
        self.more = 0;
        self.is_told = false;
    }

    /// Says that a block is not drawn from its own picture.
    #[inline(always)]
    pub(super) fn has_no_mode(&mut self, square: Square) {
        self.has_mode(square, FLAT);
    }

    #[inline(always)]
    pub(super) fn has_mode(&mut self, square: Square, mode: u8) {
        let [across, down] = self.inside(square);
        let count = square.size - FOUR;
        lay(&mut self.modes_above, (across / 4, count), mode);
        lay(&mut self.modes_left, (down / 4, count), mode);
    }

    /// The three modes a square is likeliest to be drawn in.
    pub(super) fn likely_modes(&self, square: Square) -> [u8; 3] {
        let [across, down] = self.inside(square);
        let has_left = across > 0 || self.around.left;
        let left = if has_left {
            self.modes_left[down / 4]
        } else {
            FLAT
        };
        let above = if down > 0 {
            self.modes_above[across / 4]
        } else {
            FLAT
        };
        likely([left, above])
    }
}

/// The likeliest modes of a square beside others drawn in `both`.
fn likely(both: [u8; 2]) -> [u8; 3] {
    const STRAIGHT_DOWN: u8 = 26;
    const SMOOTH: u8 = 0;
    let [left, above] = both;
    match left {
        SMOOTH | FLAT if left == above => [SMOOTH, FLAT, STRAIGHT_DOWN],
        _ if left == above => [left, 2 + (left + 29) % 32, 2 + (left - 1) % 32],
        _ => {
            let others = [SMOOTH, FLAT, STRAIGHT_DOWN];
            let other = others.into_iter().find(|other| !both.contains(other));
            [left, above, other.unwrap_or(STRAIGHT_DOWN)]
        }
    }
}
