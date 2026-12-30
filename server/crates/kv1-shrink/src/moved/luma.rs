use super::filter::Filter;
use crate::lanes::{Eight, Four};
use crate::plane::Rows;

/// The filter of the luma, whose vectors tell quarters of a sample.
pub(crate) struct Luma;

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

impl Filter for Luma {
    const REACH: usize = 7;
    const STEPS: u32 = 2;

    #[inline(always)]
    fn along(to: &mut [Eight], from: Rows<16>, (part, bits): (usize, i32)) {
        by_part!(part, along, (to, from, bits));
    }

    #[inline(always)]
    fn down(to: &mut [Eight], rows: &[Eight], (part, bits): (usize, i32)) {
        by_part!(part, down, (to, rows, bits));
    }

    #[inline(always)]
    fn under(to: &mut [Eight], woven: &[[Eight; 2]], part: usize) {
        const PAIRS: [[[i16; 2]; 4]; 4] = [
            [[0, 0], [0, 64], [0, 0], [0, 0]],
            [[-1, 4], [-10, 58], [17, -5], [1, 0]],
            [[-1, 4], [-11, 40], [40, -11], [4, -1]],
            [[0, 1], [-5, 17], [58, -10], [4, -1]],
        ];
        let taps = PAIRS[part].map(|[one, other]| Eight::all(one).woven(Eight::all(other))[0]);
        for (to, woven) in to.iter_mut().zip(woven.windows(Self::REACH)) {
            let half = |half: usize| {
                let sum = |nth: usize| woven[2 * nth][half].sums(taps[nth]);
                sum(0).plus(sum(1)).plus(sum(2).plus(sum(3)))
            };
            *to = Four::without(half(0), half(1), 6);
        }
    }
}

#[inline(always)]
fn along<const PART: usize>(to: &mut [Eight], from: Rows<16>, bits: i32) {
    for (to, from) in to.iter_mut().zip(from) {
        *to = narrow::<PART>(|nth| Eight::at(from, nth), bits);
    }
}

#[inline(always)]
fn down<const PART: usize>(to: &mut [Eight], rows: &[Eight], bits: i32) {
    for (to, rows) in to.iter_mut().zip(rows.windows(Luma::REACH + 1)) {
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
