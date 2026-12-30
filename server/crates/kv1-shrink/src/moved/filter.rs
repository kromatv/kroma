use super::{FINE, From, Rect};
use crate::lanes::{Eight, Four};

/// The most rows a part has.
const HIGHEST: usize = 64;
/// How many rows a filter reaches before the first and after the last.
const REACH: usize = 7;

/// Eight columns of a part.
pub(super) struct Strip {
    pub(super) rows: [Eight; HIGHEST],
}

/// Eight columns before they are filtered along themselves, and the same rows woven two
/// by two.
pub(super) struct Between {
    rows: [Eight; HIGHEST + REACH],
    woven: [[Eight; 2]; HIGHEST + REACH - 1],
}

/// Where a part comes from, how far between two samples across and down, in quarters,
/// and how many bits its samples have.
pub(super) struct Way<'a> {
    from: &'a [i16],
    stride: usize,
    begins: usize,
    parts: [usize; 2],
    depth: i32,
}

/// Calls a filter for as many quarters as `part` says.
macro_rules! by_part {
    ($part:expr, $filter:ident, ($($with:expr),*)) => {
        match $part {
            1 => $filter::<1>($($with),*),
            2 => $filter::<2>($($with),*),
            _ => $filter::<3>($($with),*),
        }
    };
}

impl Default for Strip {
    fn default() -> Self {
        Self {
            rows: [Eight::all(0); HIGHEST],
        }
    }
}

impl Default for Between {
    fn default() -> Self {
        Self {
            rows: [Eight::all(0); HIGHEST + REACH],
            woven: [[Eight::all(0); 2]; HIGHEST + REACH - 1],
        }
    }
}

impl<'a> Way<'a> {
    #[inline(always)]
    pub(super) fn new(from: &From<'a>, part: Rect, depth: i32) -> Self {
        let vector = from.vector.map(i32::from);
        let at = [0, 1].map(|side| part.at[side] as i32 + (vector[side] >> 2));
        Self {
            from: &from.plane.each,
            stride: from.plane.stride,
            begins: from.plane.near(at),
            parts: vector.map(|vector| (vector & 3) as usize),
            depth,
        }
    }

    /// Whether it moves by whole samples.
    #[inline(always)]
    pub(super) fn is_whole(&self) -> bool {
        self.parts == [0; 2]
    }

    /// The rows it comes from, from `before` samples before its first on.
    #[inline(always)]
    pub(super) fn rows(&self, before: usize) -> impl Iterator<Item = &'a [i16]> {
        self.from[self.begins - before..].chunks_exact(self.stride)
    }

    /// Finds the first `high` rows of the eight columns from `column` on, of [`FINE`]
    /// bits.
    pub(super) fn strip(
        &self,
        column: usize,
        high: usize,
        (to, between): (&mut Strip, &mut Between),
    ) {
        let bits = self.depth - 8;
        let above = REACH / 2 * self.stride;
        let to = &mut to.rows[..high];
        let rows = &mut between.rows[..high + REACH];
        let [across, down] = self.parts;
        match (across, down) {
            (0, 0) => raise(to, (self.rows(0), column), FINE - self.depth),
            (_, 0) => {
                let rows = self.rows(REACH / 2);
                by_part!(across, along, (to, (rows, column), bits));
            }
            (0, _) => {
                raise(rows, (self.rows(above), column), 0);
                by_part!(down, down_plain, (to, rows, bits));
            }
            _ => {
                let from = self.rows(above + REACH / 2);
                by_part!(across, along, (&mut *rows, (from, column), bits));
                under(down, (rows, &mut between.woven), to);
            }
        }
    }
}

/// Reads the eight samples from `column` on of each row, `bits` higher than they are.
#[inline(always)]
fn raise<'a>(
    to: &mut [Eight],
    (from, column): (impl Iterator<Item = &'a [i16]>, usize),
    bits: i32,
) {
    for (to, from) in to.iter_mut().zip(from) {
        *to = Eight::at(from, column).raised(bits);
    }
}

/// Filters rows of eight samples along themselves, each from the first it reaches on.
#[inline(always)]
fn along<'a, const PART: usize>(
    to: &mut [Eight],
    (from, column): (impl Iterator<Item = &'a [i16]>, usize),
    bits: i32,
) {
    for (to, from) in to.iter_mut().zip(from) {
        let from = from.get(column..).and_then(<[i16]>::first_chunk);
        let from: &[i16; 16] = from.unwrap_or(&[0; 16]);
        *to = narrow::<PART>(|nth| Eight::at(from, nth), bits);
    }
}

/// Filters rows of samples along their columns.
#[inline(always)]
fn down_plain<const PART: usize>(to: &mut [Eight], rows: &[Eight], bits: i32) {
    for (to, rows) in to.iter_mut().zip(rows.windows(REACH + 1)) {
        *to = narrow::<PART>(|nth| rows[nth], bits);
    }
}

/// The sum of eight samples of at most ten bits each, by the filter of H.265 for `PART`
/// quarters, without its lowest `bits`, of which there are two at most. The sum itself
/// may have more than sixteen bits: what four fits into is held apart from the rest.
#[inline(always)]
fn narrow<const PART: usize>(sample: impl Fn(usize) -> Eight, bits: i32) -> Eight {
    let (fours, rest) = if PART == 2 {
        let pair = |nth: usize| sample(nth).plus(sample(7 - nth));
        let [far, third, second, near] = [0, 1, 2, 3].map(pair);
        let fours = near
            .times(Eight::all(10))
            .plus(third)
            .minus(second.times(Eight::all(3)));
        (fours, second.minus(far))
    } else {
        // -1 4 -10 58 17 -5 1 0, or the same from the other end.
        let at = |nth: usize| sample(if PART == 1 { nth } else { 7 - nth });
        let twice = at(3).minus(at(2));
        let shared = twice.plus(twice).plus(at(4)).minus(at(5));
        let fours = at(1)
            .plus(at(3).times(Eight::all(12)))
            .plus(at(4).times(Eight::all(3)))
            .plus(shared);
        (fours, shared.plus(at(6)).minus(at(0)))
    };
    fours.raised(2 - bits).plus(rest.lowered(bits))
}

/// Filters rows of [`FINE`] bits along their columns.
#[inline(always)]
fn under(part: usize, (rows, woven): (&[Eight], &mut [[Eight; 2]]), to: &mut [Eight]) {
    const PAIRS: [[[i16; 2]; 4]; 4] = [
        [[0, 0], [0, 64], [0, 0], [0, 0]],
        [[-1, 4], [-10, 58], [17, -5], [1, 0]],
        [[-1, 4], [-11, 40], [40, -11], [4, -1]],
        [[0, 1], [-5, 17], [58, -10], [4, -1]],
    ];
    let taps = PAIRS[part].map(|[one, other]| Eight::all(one).woven(Eight::all(other))[0]);
    for (woven, two) in woven.iter_mut().zip(rows.windows(2)) {
        *woven = two[0].woven(two[1]);
    }
    for (to, woven) in to.iter_mut().zip(woven.windows(REACH)) {
        let half = |half: usize| {
            let sum = |nth: usize| woven[2 * nth][half].sums(taps[nth]);
            sum(0).plus(sum(1)).plus(sum(2).plus(sum(3)))
        };
        *to = Four::without(half(0), half(1), 6);
    }
}
