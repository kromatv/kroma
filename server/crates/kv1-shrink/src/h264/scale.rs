//! From levels to coefficients and back.

use crate::coarser::{COARSEST, UP, UP_ALONE};
use crate::lanes::Eight;

use super::turns::Rows;

/// How many ways there are for levels to be coarse.
const COUNT: usize = COARSEST as usize + 1;

/// Where the levels of a square of four lie in rows of eight, in the order they are told.
pub(crate) const FOUR: [u8; 16] = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 25, 18, 11, 19, 26, 27];
/// The same of a square of eight.
pub(crate) const EIGHT: [u8; 64] = [
    0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20,
    13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59,
    52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
];

/// What a coefficient is by its level, 16 times as large for the squares of four and 64
/// for those of eight, in the order they are told.
pub(crate) struct Scale {
    pub(crate) fours: [i32; 16],
    pub(crate) eights: [i32; 64],
    /// How the coefficients of four squares of four become levels, or those of one of
    /// eight.
    pub(crate) there: [Share; 2],
    /// How far off samples may be for no level to stand for it, in squares of four and in
    /// those of eight.
    pub(crate) near: [i32; 2],
}

/// `share` of a coefficient of 65536 is its level, once `up` is added to it.
pub(crate) struct Share {
    share: Rows,
    up: [Rows; 2],
}

pub(crate) struct Scales(Vec<Scale>);

/// How much larger a coefficient is than what it stands for once it is found anew, along
/// each side.
const LARGER: [f32; 4] = [4.0, 5.0, 4.0, 5.0];
const LARGER_EIGHT: [f32; 8] = [8.0, 9.03125, 5.0, 9.03125, 8.0, 9.03125, 5.0, 9.03125];

fn of_four(coarseness: usize, at: u8) -> i32 {
    const STEPS: [[i32; 3]; 6] = [
        [10, 13, 16],
        [11, 14, 18],
        [13, 16, 20],
        [14, 18, 23],
        [16, 20, 25],
        [18, 23, 29],
    ];
    let odd = (at & 1) + (at >> 3 & 1);
    (16 * STEPS[coarseness % 6][usize::from(odd)]) << (coarseness / 6)
}

fn of_eight(coarseness: usize, at: u8) -> i32 {
    const STEPS: [[i32; 6]; 6] = [
        [20, 18, 32, 19, 25, 24],
        [22, 19, 35, 21, 28, 26],
        [26, 23, 42, 24, 33, 31],
        [28, 25, 45, 26, 35, 33],
        [32, 28, 51, 30, 40, 38],
        [36, 32, 58, 34, 46, 43],
    ];
    const SORTS: [usize; 8] = [0, 1, 2, 1, 0, 1, 2, 1];
    const NUMBERS: [[usize; 3]; 3] = [[0, 3, 4], [3, 1, 5], [4, 5, 2]];
    let [across, down] = [at & 7, at >> 3].map(|at| SORTS[usize::from(at)]);
    let nth = NUMBERS[across][down];
    (16 * STEPS[coarseness % 6][nth]) << (coarseness / 6)
}

impl Share {
    /// For coefficients each of which is `step` of its place times its level.
    fn new(step: impl Fn(usize) -> f32) -> Self {
        let rows = |of: &dyn Fn(f32) -> i16| -> Rows {
            std::array::from_fn(|row| {
                Eight::of(&std::array::from_fn(|column| of(step(8 * row + column))))
            })
        };
        Self {
            share: rows(&|step| (65536.0 / step).min(32767.0) as i16),
            up: [UP, UP_ALONE].map(|up| rows(&|step| (step * up).min(16383.0) as i16)),
        }
    }

    /// Makes levels of `rows`, and says whether any is left.
    #[inline(always)]
    pub(crate) fn of(&self, rows: &mut [Eight], is_alone: bool) -> bool {
        let up = &self.up[usize::from(is_alone)];
        let mut any = Eight::all(0);
        for (row, (share, up)) in rows.iter_mut().zip(self.share.iter().zip(up)) {
            *row = row
                .size()
                .plus_held(*up)
                .times_high(*share)
                .on_side_of(*row);
            any = any.or(*row);
        }
        !any.is_nothing()
    }
}

impl Scale {
    fn new(coarseness: usize) -> Self {
        let four = |at: usize| {
            let at = at & 3 | at >> 3 & 3 << 3;
            let larger = LARGER[at & 3] * LARGER[at >> 3];
            of_four(coarseness, at as u8) as f32 * larger / (16.0 * 64.0)
        };
        let eight = |at: usize| {
            let larger = LARGER_EIGHT[at & 7] * LARGER_EIGHT[at >> 3];
            of_eight(coarseness, at as u8) as f32 * larger / (64.0 * 64.0)
        };
        Self {
            fours: FOUR.map(|at| of_four(coarseness, at)),
            eights: EIGHT.map(|at| of_eight(coarseness, at)),
            there: [Share::new(four), Share::new(eight)],
            near: [11, 12].map(|bits| of_four(coarseness, 0) >> bits),
        }
    }

    /// The level of an even one of a square that is drawn as a whole, by the sum it is.
    pub(crate) fn even(&self, sum: i32) -> i16 {
        let step = self.fours[0] as f32 / 16.0;
        let level = (sum.abs() as f32 / step + UP_ALONE) as i16;
        if sum < 0 { -level } else { level }
    }
}

/// The places a row of four bits stands for, by where the row is and by its bits.
type Orders<const ROWS: usize> = [[u64; 16]; ROWS];

const fn orders<const ROWS: usize, const COUNT: usize>(places: &[u8; COUNT]) -> Orders<ROWS> {
    let mut orders = [[0; 16]; ROWS];
    let mut place = 0;
    while place < COUNT {
        let at = places[place] as usize;
        let mut bits = 0;
        while bits < 16 {
            orders[at / 4][bits] |= ((bits >> (at % 4) & 1) as u64) << place;
            bits += 1;
        }
        place += 1;
    }
    orders
}

static OF_FOUR: Orders<8> = orders(&FOUR);
static OF_EIGHT: Orders<16> = orders(&EIGHT);

/// The bits of a square of four, which are told by its places in rows of eight, in the
/// order its levels are told.
#[inline(always)]
pub(crate) fn in_order_of_four(told: u64) -> u64 {
    let row = |nth: usize| OF_FOUR[2 * nth][(told >> (8 * nth) & 15) as usize];
    row(0) | row(1) | row(2) | row(3)
}

/// The same of a square of eight.
#[inline(always)]
pub(crate) fn in_order_of_eight(told: u64) -> u64 {
    let rows = OF_EIGHT.iter().enumerate();
    rows.fold(0, |all, (nth, row)| {
        all | row[(told >> (4 * nth) & 15) as usize]
    })
}

impl Scales {
    pub(crate) fn new() -> Self {
        Self((0..COUNT).map(Scale::new).collect())
    }

    pub(crate) fn of(&self, coarseness: i32) -> &Scale {
        &self.0[coarseness as usize]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn in_order(places: &[u8], told: u64) -> u64 {
        let places = places.iter().enumerate();
        places.fold(0, |all, (nth, at)| all | (told >> at & 1) << nth)
    }

    #[test]
    fn places_in_rows_are_put_in_the_order_they_are_told_in() {
        const TOLD: u64 = 0x9A3C_05F1_7E22_48DB;
        const IN_FOURS: u64 = 0x0F0F_0F0F;

        assert_eq!(in_order_of_eight(TOLD), in_order(&EIGHT, TOLD));
        assert_eq!(in_order_of_four(TOLD), in_order(&FOUR, TOLD & IN_FOURS));
        assert_eq!(orders::<16, 64>(&EIGHT), OF_EIGHT);
    }
}
