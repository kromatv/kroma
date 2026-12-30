//! Transforms by cosines of 8 samples a side and more. Each of their rows is the same
//! on both sides of its middle, or the same but for the sign, so half of it is enough.

use super::Samples;
use super::turns::Shares;
use crate::lanes::{Eight, Four};

/// The rows of a transform whose halves are alike: the first, and how far apart they
/// are. Those of the evens are alike once more on both sides of a quarter.
const ODD: (usize, usize) = (1, 2);
const EVENS: [(usize, usize); 2] = [(0, 4), (2, 4)];

/// The shares of one way through a transform, output by output.
pub(crate) struct Halves {
    odd: Vec<Shares>,
    evens: [Vec<Shares>; 2],
}

/// Eight sums, four and four.
type Sums = [Four; 2];

impl Halves {
    /// From samples to coefficients, by what `one` says of a row at a place.
    pub(super) fn there(side: usize, one: impl Fn(usize, usize) -> i16) -> Self {
        Self::of(side, |(first, step), to, from| one(first + step * to, from))
    }

    /// From coefficients to samples.
    pub(super) fn back(side: usize, one: impl Fn(usize, usize) -> i16) -> Self {
        Self::of(side, |(first, step), to, from| one(first + step * from, to))
    }

    fn of(side: usize, one: impl Fn((usize, usize), usize, usize) -> i16) -> Self {
        let list = |rows: (usize, usize), count: usize| {
            let all = (0..count).flat_map(|to| (0..count / 2).map(move |pair| (to, 2 * pair)));
            let shares = |(to, from): (usize, usize)| {
                std::array::from_fn(|lane| one(rows, to, from + lane % 2))
            };
            all.map(shares).collect()
        };
        Self {
            odd: list(ODD, side / 2),
            evens: EVENS.map(|rows| list(rows, side / 4)),
        }
    }
}

/// `begins` and what each of the pairs of `inputs` adds to the output number `to`.
#[inline(always)]
fn sums(
    begins: Sums,
    inputs: &[[Eight; 2]],
    (shares, to, each): (&[Shares], usize, usize),
) -> Sums {
    let shares = shares.get(to * each..).unwrap_or_default();
    let mut sums = begins;
    for (input, share) in inputs.iter().zip(shares) {
        let share = Eight::of(share);
        sums = [0, 1].map(|half| sums[half].plus(input[half].sums(share)));
    }
    sums
}

/// Puts the outputs of eight columns, from `across` on, where they are eight rows.
#[inline(always)]
fn put<const SIDE: usize>(outputs: &[Eight; SIDE], to: &mut Samples, across: usize) {
    for (nth, eight) in outputs.as_chunks().0.iter().enumerate() {
        for (row, eight) in Eight::turned(*eight).into_iter().enumerate() {
            eight.put(to, (across + row) * SIDE + 8 * nth);
        }
    }
}

#[inline(always)]
fn plus(one: Sums, other: Sums) -> Sums {
    [one[0].plus(other[0]), one[1].plus(other[1])]
}

#[inline(always)]
fn minus(one: Sums, other: Sums) -> Sums {
    [one[0].minus(other[0]), one[1].minus(other[1])]
}

/// Turns the columns of a block of samples into rows of coefficients.
#[inline(never)]
pub(super) fn there<const SIDE: usize>(
    halves: &Halves,
    from: &Samples,
    (to, without): (&mut Samples, i32),
) {
    let half = [Four::all(1 << (without - 1)); 2];
    let nothing = Eight::all(0);
    for across in (0..SIDE).step_by(8) {
        let (odd, evens) = folded::<SIDE>(from, across);
        let mut outputs = [nothing; SIDE];
        let mut find = |inputs: &[[Eight; 2]], shares: &[Shares], (first, step): (usize, usize)| {
            for (nth, output) in outputs[first..].iter_mut().step_by(step).enumerate() {
                let [first, last] = sums(half, inputs, (shares, nth, inputs.len()));
                *output = first.without(last, without);
            }
        };
        find(&odd[..SIDE / 4], &halves.odd, ODD);
        find(&evens[0][..SIDE / 8], &halves.evens[0], EVENS[0]);
        find(&evens[1][..SIDE / 8], &halves.evens[1], EVENS[1]);
        put(&outputs, to, across);
    }
}

type Pairs = [[Eight; 2]; 8];

/// What the odd rows are found from and what the even ones are, of the eight columns
/// from `across` on.
#[inline(always)]
fn folded<const SIDE: usize>(from: &Samples, across: usize) -> (Pairs, [Pairs; 2]) {
    let nothing = Eight::all(0);
    let row = |row: usize| Eight::at(from, row * SIDE + across);
    let (mut sums, mut odd) = ([nothing; 16], [nothing; 16]);
    for at in 0..SIDE / 2 {
        let (one, other) = (row(at), row(SIDE - 1 - at));
        (sums[at], odd[at]) = (one.plus(other), one.minus(other));
    }
    let mut evens = [[nothing; 16]; 2];
    for at in 0..SIDE / 4 {
        let (one, other) = (sums[at], sums[SIDE / 2 - 1 - at]);
        (evens[0][at], evens[1][at]) = (one.plus(other), one.minus(other));
    }
    let pairs = |all: [Eight; 16]| std::array::from_fn(|at| all[2 * at].woven(all[2 * at + 1]));
    (pairs(odd), evens.map(pairs))
}

/// Turns the columns of a block of coefficients into rows of samples.
#[inline(never)]
pub(super) fn back<const SIDE: usize>(
    halves: &Halves,
    from: &Samples,
    (to, without): (&mut Samples, i32),
) {
    let nothing = Eight::all(0);
    for across in (0..SIDE).step_by(8) {
        let rows: [Eight; SIDE] = std::array::from_fn(|row| Eight::at(from, row * SIDE + across));
        let last = rows.iter().rposition(|row| !row.is_nothing());
        let mut outputs = [nothing; SIDE];
        if let Some(last) = last {
            unfolded(halves, &rows[..=last], (&mut outputs, without));
        }
        put(&outputs, to, across);
    }
}

/// Finds the rows of samples of eight columns from the `rows` of their coefficients.
#[inline(always)]
fn unfolded<const SIDE: usize>(
    halves: &Halves,
    rows: &[Eight],
    (outputs, without): (&mut [Eight; SIDE], i32),
) {
    let none = [Four::all(0); 2];
    let half = [Four::all(1 << (without - 1)); 2];
    let [low, high] = EVENS.map(|which| pairs(rows, which));
    let (low, high) = (
        &low[..rows.len().div_ceil(8)],
        &high[..(rows.len() + 5) / 8],
    );
    let mut evens = [none; 16];
    for at in 0..SIDE / 4 {
        let one = sums(half, low, (&halves.evens[0], at, SIDE / 8));
        let other = sums(none, high, (&halves.evens[1], at, SIDE / 8));
        evens[at] = plus(one, other);
        evens[SIDE / 2 - 1 - at] = minus(one, other);
    }
    let odd = &pairs(rows, ODD)[..(rows.len() + 2) / 4];
    for (at, even) in evens[..SIDE / 2].iter().enumerate() {
        let odd = sums(none, odd, (&halves.odd, at, SIDE / 4));
        let whole = |[first, last]: Sums| first.without(last, without);
        outputs[at] = whole(plus(*even, odd));
        outputs[SIDE - 1 - at] = whole(minus(*even, odd));
    }
}

/// Those of `rows` that begin at the first of `which`, woven two by two.
#[inline(always)]
fn pairs(rows: &[Eight], (first, step): (usize, usize)) -> Pairs {
    let nothing = Eight::all(0);
    let row = |at: usize| rows.get(first + step * at).copied().unwrap_or(nothing);
    let mut pairs = [[nothing; 2]; 8];
    let count = rows.len().saturating_sub(first).div_ceil(2 * step);
    for (at, pair) in pairs.iter_mut().take(count).enumerate() {
        *pair = row(2 * at).woven(row(2 * at + 1));
    }
    pairs
}
