use super::filter::Filter;
use crate::lanes::{Eight, Four};
use crate::plane::Rows;

/// The filter of the chroma, whose vectors tell eighths of a sample.
pub(crate) struct Chroma;

/// How much each of four samples in a row counts for a place between the middle two, in
/// thirty-seconds, by how many eighths after the first of those it is.
const TAPS: [[i16; 4]; 8] = [
    [0, 32, 0, 0],
    [-1, 29, 5, -1],
    [-2, 27, 8, -1],
    [-3, 23, 14, -2],
    [-2, 18, 18, -2],
    [-2, 14, 23, -3],
    [-1, 8, 27, -2],
    [-1, 5, 29, -1],
];

/// The sum of four samples of at most ten bits each. It is held within sixteen bits by
/// what a sample in the middle comes to, which is taken away and added again.
struct Narrow {
    taps: [Eight; 4],
    middle: [Eight; 2],
    raised: i32,
    lowered: i32,
}

impl Narrow {
    #[inline(always)]
    fn new((steps, bits): (usize, i32)) -> Self {
        const MIDDLE: i16 = 32 * 128;
        Self {
            taps: TAPS[steps].map(Eight::all),
            middle: [MIDDLE << bits, 2 * MIDDLE].map(Eight::all),
            raised: i32::from(bits == 0),
            lowered: (bits - 1).max(0),
        }
    }

    #[inline(always)]
    fn of(&self, sample: impl Fn(usize) -> Eight) -> Eight {
        let part = |nth: usize| sample(nth).times(self.taps[nth]);
        let sum = part(0).plus(part(1)).plus(part(2).plus(part(3)));
        let apart = sum.minus(self.middle[0]);
        let fine = apart.raised(self.raised).lowered(self.lowered);
        fine.plus(self.middle[1])
    }
}

impl Filter for Chroma {
    const REACH: usize = 3;
    const STEPS: u32 = 3;

    #[inline(always)]
    fn along(to: &mut [Eight], from: Rows<16>, by: (usize, i32)) {
        let narrow = Narrow::new(by);
        for (to, from) in to.iter_mut().zip(from) {
            *to = narrow.of(|nth| Eight::at(from, nth));
        }
    }

    #[inline(always)]
    fn down(to: &mut [Eight], rows: &[Eight], by: (usize, i32)) {
        let narrow = Narrow::new(by);
        for (to, rows) in to.iter_mut().zip(rows.windows(Self::REACH + 1)) {
            *to = narrow.of(|nth| rows[nth]);
        }
    }

    #[inline(always)]
    fn under(to: &mut [Eight], woven: &[[Eight; 2]], steps: usize) {
        let [one, two, three, four] = TAPS[steps].map(Eight::all);
        let taps = [one.woven(two)[0], three.woven(four)[0]];
        for (to, woven) in to.iter_mut().zip(woven.windows(Self::REACH)) {
            let half = |half: usize| {
                let [first, last] = [woven[0][half], woven[2][half]];
                first.sums(taps[0]).plus(last.sums(taps[1]))
            };
            *to = Four::without(half(0), half(1), 5);
        }
    }
}
