use super::{MOST, Samples};
use crate::lanes::{Eight, Four};

/// What a sample of each place adds to each coefficient, or the other way round: the
/// shares of two inputs beside each other, for each output.
type Pairs = [[i16; 64]; 16];

/// A transform of H.265 there and back.
pub(crate) struct Turn {
    side: usize,
    there: Pairs,
    back: Pairs,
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

fn pairs(side: usize, share: impl Fn(usize, usize) -> i16) -> Pairs {
    let mut pairs = [[0; 64]; 16];
    for (pair, shares) in pairs[..side / 2].iter_mut().enumerate() {
        for (at, place) in shares[..2 * side].iter_mut().enumerate() {
            *place = share(at / 2, 2 * pair + at % 2);
        }
    }
    pairs
}

impl Turns {
    pub(crate) fn new() -> Self {
        let of_cosines = |side: usize| {
            let one = |row: usize, at: usize| {
                let angle = std::f64::consts::PI * ((2 * at + 1) * row) as f64 / (2 * side) as f64;
                let length = if row == 0 { 1.0 } else { 2.0 };
                ((length / side as f64).sqrt() * angle.cos() * 16384.0).round() as i16
            };
            Turn {
                side,
                there: pairs(side, one),
                back: pairs(side, |at, row| cosine(side, row, at) as i16),
            }
        };
        let of_sines = Turn {
            side: 4,
            there: pairs(4, |row, at| {
                (f64::from(SINES[4 * row + at]) * 128.0).round() as i16
            }),
            back: pairs(4, |at, row| SINES[4 * row + at] as i16),
        };
        Self([
            of_cosines(4),
            of_cosines(8),
            of_cosines(16),
            of_cosines(32),
            of_sines,
        ])
    }

    /// That of blocks of `1 << size` samples a side.
    pub(crate) fn of(&self, size: u32, is_in_sines: bool) -> &Turn {
        &self.0[if is_in_sines { 4 } else { size as usize - 2 }]
    }
}

impl Turn {
    /// The coefficients of a block.
    pub(crate) fn there(&self, samples: &Samples, coefficients: &mut Samples) {
        const WITHOUT: i32 = 14;
        let mut between = [0; MOST];
        rows((&self.there, self.side), samples, (&mut between, WITHOUT));
        columns((&self.there, self.side), &between, (coefficients, WITHOUT));
    }

    /// What `coefficients` add to samples of `depth` bits, to the last bit.
    pub(crate) fn back(&self, coefficients: &Samples, depth: i32, samples: &mut Samples) {
        let mut between = [0; MOST];
        columns((&self.back, self.side), coefficients, (&mut between, 7));
        rows((&self.back, self.side), &between, (samples, 20 - depth));
    }
}

/// Turns each row of a block.
#[inline(always)]
fn rows((pairs, side): (&Pairs, usize), from: &Samples, (to, without): (&mut Samples, i32)) {
    let half = Four::all(1 << (without - 1));
    let count = side.div_ceil(8);
    for row in 0..side {
        let mut sums = [[half; 2]; 4];
        let (inputs, _) = from[row * side..][..side].as_chunks();
        for (input, shares) in inputs.iter().zip(pairs) {
            if *input == [0, 0] {
                continue;
            }
            let input = Eight::pairs(*input);
            for (nth, sums) in sums[..count].iter_mut().enumerate() {
                sums[0] = sums[0].plus(input.sums(Eight::at(shares, 16 * nth)));
                sums[1] = sums[1].plus(input.sums(Eight::at(shares, 16 * nth + 8)));
            }
        }
        for (nth, [first, last]) in sums[..count].iter().enumerate() {
            first.without(*last, without).put(to, row * side + 8 * nth);
        }
    }
}

/// Turns each column of a block.
#[inline(always)]
fn columns((pairs, side): (&Pairs, usize), from: &Samples, (to, without): (&mut Samples, i32)) {
    let nothing = Eight::all(0);
    let half = Four::all(1 << (without - 1));
    for across in (0..side).step_by(8) {
        let mut inputs = [([nothing; 2], 0); 16];
        let mut count = 0;
        for pair in 0..side / 2 {
            let row = |row: usize| Eight::at(from, row * side + across);
            let [first, second] = [row(2 * pair), row(2 * pair + 1)];
            if !first.or(second).is_nothing() {
                inputs[count] = (first.woven(second), pair);
                count += 1;
            }
        }
        for row in 0..side {
            let mut sums = [half; 2];
            for (input, pair) in &inputs[..count] {
                let shares = &pairs[*pair];
                let share = Eight::pairs([shares[2 * row], shares[2 * row + 1]]);
                sums = [0, 1].map(|nth| sums[nth].plus(input[nth].sums(share)));
            }
            sums[0]
                .without(sums[1], without)
                .put(to, row * side + across);
        }
    }
}
