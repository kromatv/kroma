use super::Samples;
use super::halves::{Halves, back, there};
use crate::lanes::{Eight, Four};

/// What two inputs beside each other add to one output, for eight columns at once.
pub(super) type Shares = [i16; 8];

/// A transform of H.265 there and back.
pub(crate) enum Turn {
    /// One of four samples a side: the shares of each output in turn.
    Four([[Shares; 8]; 2]),
    /// One of so many samples a side.
    More(usize, [Halves; 2]),
}

/// Those of 4 to 32 samples a side, then the one by sines.
pub(crate) struct Turns([Turn; 5]);

const SINES: [i32; 16] = [
    29, 55, 74, 84, 74, 74, 0, -74, 84, -29, -74, 55, 55, -84, 74, -29,
];

/// The row `row` of the transform of `side` samples by cosines, at `at`.
fn cosine(side: usize, row: usize, at: usize) -> i32 {
    const QUARTER: [i32; 33] = [
        64, 90, 90, 90, 89, 88, 87, 85, 83, 82, 80, 78, 75, 73, 70, 67, 64, 61, 57, 54, 50, 46, 43,
        38, 36, 31, 25, 22, 18, 13, 9, 4, 0,
    ];
    if row == 0 {
        return 64;
    }
    let angle = (2 * at + 1) * row * (32 / side) % 128;
    let angle = if angle > 64 { 128 - angle } else { angle };
    if angle > 32 {
        -QUARTER[64 - angle]
    } else {
        QUARTER[angle]
    }
}

/// The same row of the one that undoes it, as long as it has to be.
fn long_cosine(side: usize, row: usize, at: usize) -> f64 {
    let angle = std::f64::consts::PI * ((2 * at + 1) * row) as f64 / (2 * side) as f64;
    let length = if row == 0 { 1.0 } else { 2.0 };
    (length / side as f64).sqrt() * angle.cos() * 16384.0
}

fn fours(share: impl Fn(usize, usize) -> i16) -> [Shares; 8] {
    std::array::from_fn(|at| {
        let (to, pair) = (at / 2, at % 2);
        std::array::from_fn(|lane| share(to, 2 * pair + lane % 2))
    })
}

impl Turns {
    pub(crate) fn new() -> Self {
        let long = |side: usize, row: usize, at: usize| long_cosine(side, row, at).round() as i16;
        let short = |side: usize, row: usize, at: usize| cosine(side, row, at) as i16;
        let sine = |row: usize, at: usize| SINES[4 * row + at];
        let more = |side: usize| {
            let there = Halves::there(side, |row, at| long(side, row, at));
            let back = Halves::back(side, |row, at| short(side, row, at));
            Turn::More(side, [there, back])
        };
        Self([
            Turn::Four([
                fours(|row, at| long(4, row, at)),
                fours(|at, row| short(4, row, at)),
            ]),
            more(8),
            more(16),
            more(32),
            Turn::Four([
                fours(|row, at| (128 * sine(row, at)) as i16),
                fours(|at, row| sine(row, at) as i16),
            ]),
        ])
    }

    /// That of blocks of `1 << size` samples a side.
    pub(crate) fn of(&self, size: u32, is_in_sines: bool) -> &Turn {
        &self.0[if is_in_sines { 4 } else { size as usize - 2 }]
    }
}

impl Turn {
    /// Finds the coefficients of a block, `between` holding what is half done.
    pub(crate) fn there(&self, samples: &Samples, [between, coefficients]: [&mut Samples; 2]) {
        const WITHOUT: [i32; 2] = [14; 2];
        match self {
            Self::Four([shares, _]) => four_twice(shares, (samples, coefficients), WITHOUT),
            Self::More(side, [halves, _]) => {
                let way = match side {
                    8 => there::<8>,
                    16 => there::<16>,
                    _ => there::<32>,
                };
                way(halves, samples, (between, WITHOUT[0]));
                way(halves, between, (coefficients, WITHOUT[1]));
            }
        }
    }

    /// Finds what `coefficients` add to samples of `depth` bits, to the last bit.
    pub(crate) fn back(
        &self,
        coefficients: &Samples,
        depth: i32,
        [between, samples]: [&mut Samples; 2],
    ) {
        let without = [7, 20 - depth];
        match self {
            Self::Four([_, shares]) => four_twice(shares, (coefficients, samples), without),
            Self::More(side, [_, halves]) => {
                let way = match side {
                    8 => back::<8>,
                    16 => back::<16>,
                    _ => back::<32>,
                };
                way(halves, coefficients, (between, without[0]));
                way(halves, between, (samples, without[1]));
            }
        }
    }
}

/// Turns the columns of a block of four samples a side, then its rows.
#[inline(always)]
fn four_twice(shares: &[Shares; 8], (from, to): (&Samples, &mut Samples), without: [i32; 2]) {
    let block = [0, 8].map(|at| Eight::at(from, at));
    let between = four(shares, block, without[0]);
    let [first, last] = four(shares, between, without[1]);
    first.put(to, 0);
    last.put(to, 8);
}

/// Turns the columns of a block of four, two rows beside each other, into rows.
#[inline(always)]
fn four(shares: &[Shares; 8], rows: [Eight; 2], without: i32) -> [Eight; 2] {
    let half = Four::all(1 << (without - 1));
    let pairs = rows.map(|two| two.woven(two.woven_halves(two)[1])[0]);
    let row = |to: usize| {
        let share = |pair: usize| pairs[pair].sums(Eight::of(&shares[2 * to + pair]));
        half.plus(share(0)).plus(share(1))
    };
    let [first, last] = [0, 2].map(|to| row(to).without(row(to + 1), without));
    let [even, odd] = first.woven(last);
    even.woven(odd)
}
