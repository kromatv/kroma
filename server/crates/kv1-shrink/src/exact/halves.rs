//! Transforms by cosines of 8 samples a side and more. Each of their rows is the same
//! on both sides of its middle, or the same but for the sign, so half of it is enough.

use super::Samples;
use super::turns::Shares;
use crate::lanes::{Eight, Four};

/// The rows of a transform whose halves are alike: the first, and how far apart they
/// are. Those of the evens are alike once more on both sides of a quarter.
const ODD: (usize, usize) = (1, 2);
const EVENS: [(usize, usize); 2] = [(0, 4), (2, 4)];

/// What the pairs of inputs add to one output of the odd rows, and to one of the evens.
type OfOdd = [Shares; 8];
type OfEven = [Shares; 4];

/// The shares of one way through a transform, output by output.
pub(crate) struct Halves {
    odd: [OfOdd; 16],
    evens: [[OfEven; 8]; 2],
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
        let shares = |rows: (usize, usize), count: usize, (to, pair): (usize, usize)| {
            let is_there = to < count && pair < count / 2;
            let share = |lane: usize| one(rows, to, 2 * pair + lane % 2);
            std::array::from_fn(|lane| if is_there { share(lane) } else { 0 })
        };
        let odd = |to| std::array::from_fn(|pair| shares(ODD, side / 2, (to, pair)));
        let even = |rows, to| std::array::from_fn(|pair| shares(rows, side / 4, (to, pair)));
        Self {
            odd: std::array::from_fn(odd),
            evens: EVENS.map(|rows| std::array::from_fn(|to| even(rows, to))),
        }
    }
}

/// `begins` and what each of the first `count` pairs of `inputs` adds to an output.
#[inline(always)]
fn sums(begins: Sums, (inputs, count): (&[[Eight; 2]; 8], usize), shares: &[Shares]) -> Sums {
    let mut sums = begins;
    for (input, share) in inputs[..count].iter().zip(shares) {
        let share = Eight::of(share);
        sums = [
            sums[0].plus(input[0].sums(share)),
            sums[1].plus(input[1].sums(share)),
        ];
    }
    sums
}

#[inline(always)]
fn plus(one: Sums, other: Sums) -> Sums {
    [one[0].plus(other[0]), one[1].plus(other[1])]
}

#[inline(always)]
fn minus(one: Sums, other: Sums) -> Sums {
    [one[0].minus(other[0]), one[1].minus(other[1])]
}

/// Puts the `outputs` of eight columns, from `across` on, where they are eight rows.
#[inline(always)]
fn put<const SIDE: usize>(outputs: &[Eight], to: &mut Samples, across: usize) {
    let rows = to.as_chunks_mut::<SIDE>().0[across..].first_chunk_mut::<8>();
    let Some(rows) = rows else {
        return;
    };
    for (nth, eight) in outputs.as_chunks().0.iter().enumerate() {
        for (row, eight) in rows.iter_mut().zip(Eight::turned(*eight)) {
            eight.put(row, 8 * nth);
        }
    }
}

/// Turns a block of samples into coefficients, of which it finds the first `REACH`
/// across and down.
#[inline(never)]
pub(super) fn there<const SIDE: usize, const REACH: usize>(
    halves: &Halves,
    from: &Samples,
    ([between, to], without): ([&mut Samples; 2], [i32; 2]),
) {
    for across in (0..SIDE).step_by(8) {
        let outputs: [Eight; REACH] = found::<SIDE, REACH>(halves, (from, across), without[0]);
        put::<SIDE>(&outputs, between, across);
    }
    for across in (0..REACH).step_by(8) {
        let outputs: [Eight; REACH] = found::<SIDE, REACH>(halves, (between, across), without[1]);
        put::<SIDE>(&outputs, to, across);
    }
}

/// The eight columns of a block from `across` on.
#[inline(always)]
fn columns<const SIDE: usize, const DOWN: usize>(from: &Samples, across: usize) -> [Eight; DOWN] {
    let rows = from.as_chunks::<SIDE>().0;
    std::array::from_fn(|row| Eight::at(&rows[row], across))
}

/// The first coefficients of eight columns.
#[inline(always)]
fn found<const SIDE: usize, const REACH: usize>(
    halves: &Halves,
    (from, across): (&Samples, usize),
    without: i32,
) -> [Eight; REACH] {
    let half = [Four::all(1 << (without - 1)); 2];
    let nothing = Eight::all(0);
    let rows: [Eight; SIDE] = columns::<SIDE, SIDE>(from, across);
    let (mut whole, mut odd) = ([nothing; 16], [nothing; 16]);
    for at in 0..SIDE / 2 {
        let (one, other) = (rows[at], rows[SIDE - 1 - at]);
        (whole[at], odd[at]) = (one.plus(other), one.minus(other));
    }
    let mut evens = [[nothing; 16]; 2];
    for at in 0..SIDE / 4 {
        let (one, other) = (whole[at], whole[SIDE / 2 - 1 - at]);
        (evens[0][at], evens[1][at]) = (one.plus(other), one.minus(other));
    }
    let pairs = |all: &[Eight; 16]| std::array::from_fn(|at| all[2 * at].woven(all[2 * at + 1]));
    let (odd, evens) = (pairs(&odd), [pairs(&evens[0]), pairs(&evens[1])]);
    std::array::from_fn(|row| {
        let [first, last] = match row % 4 {
            0 => sums(half, (&evens[0], SIDE / 8), &halves.evens[0][row / 4]),
            2 => sums(half, (&evens[1], SIDE / 8), &halves.evens[1][row / 4]),
            _ => sums(half, (&odd, SIDE / 4), &halves.odd[row / 2]),
        };
        first.without(last, without)
    })
}

/// Turns the coefficients of a block into samples, where all after the first `REACH`
/// across and down are nothing.
#[inline(never)]
pub(super) fn back<const SIDE: usize, const REACH: usize>(
    halves: &Halves,
    from: &Samples,
    ([between, to], without): ([&mut Samples; 2], [i32; 2]),
) {
    for across in (0..REACH).step_by(8) {
        let outputs = undone::<SIDE, REACH>(halves, (from, across), without[0]);
        put::<SIDE>(&outputs, between, across);
    }
    for across in (0..SIDE).step_by(8) {
        let outputs = undone::<SIDE, REACH>(halves, (between, across), without[1]);
        put::<SIDE>(&outputs, to, across);
    }
}

/// The samples of eight columns.
#[inline(always)]
fn undone<const SIDE: usize, const REACH: usize>(
    halves: &Halves,
    (from, across): (&Samples, usize),
    without: i32,
) -> [Eight; SIDE] {
    let none = [Four::all(0); 2];
    let half = [Four::all(1 << (without - 1)); 2];
    let rows: [Eight; REACH] = columns::<SIDE, REACH>(from, across);
    let [low, high] = EVENS.map(|which| pairs(&rows, which));
    let odd = pairs(&rows, ODD);
    let mut evens = [none; 16];
    for at in 0..SIDE / 4 {
        let one = sums(half, (&low, REACH / 8), &halves.evens[0][at]);
        let other = sums(none, (&high, REACH / 8), &halves.evens[1][at]);
        evens[at] = plus(one, other);
        evens[SIDE / 2 - 1 - at] = minus(one, other);
    }
    let mut outputs = [Eight::all(0); SIDE];
    for at in 0..SIDE / 2 {
        let odd = sums(none, (&odd, REACH / 4), &halves.odd[at]);
        let whole = |[first, last]: Sums| first.without(last, without);
        outputs[at] = whole(plus(evens[at], odd));
        outputs[SIDE - 1 - at] = whole(minus(evens[at], odd));
    }
    outputs
}

/// Those of `rows` that begin at the first of `which`, woven two by two.
#[inline(always)]
fn pairs(rows: &[Eight], (first, step): (usize, usize)) -> [[Eight; 2]; 8] {
    let nothing = Eight::all(0);
    std::array::from_fn(|pair| {
        let at = first + 2 * pair * step;
        if at + step < rows.len() {
            rows[at].woven(rows[at + step])
        } else {
            [nothing; 2]
        }
    })
}

#[cfg(test)]
mod tests;
