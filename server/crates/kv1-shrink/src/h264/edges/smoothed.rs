use crate::lanes::Eight;

/// Up to how far apart samples are for an edge to be smoothed, those of both sides of it
/// and those of one.
const ACROSS: [u8; 52] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 5, 6, 7, 8, 9, 10, 12, 13, 15, 17, 20,
    22, 25, 28, 32, 36, 40, 45, 50, 56, 63, 71, 80, 90, 101, 113, 127, 144, 162, 182, 203, 226,
    255, 255,
];
const ALONG: [u8; 52] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 6, 6, 7, 7, 8, 8,
    9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15, 16, 16, 17, 17, 18, 18,
];
/// How far a sample is moved at most, by how strongly an edge is smoothed, from the first
/// coarseness on where any is.
const FIRST: usize = 17;
const FARTHEST: [[u8; 3]; 35] = [
    [0, 0, 1],
    [0, 0, 1],
    [0, 0, 1],
    [0, 0, 1],
    [0, 1, 1],
    [0, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 2],
    [1, 1, 2],
    [1, 1, 2],
    [1, 1, 2],
    [1, 2, 3],
    [1, 2, 3],
    [2, 2, 3],
    [2, 2, 4],
    [2, 3, 4],
    [2, 3, 4],
    [3, 3, 5],
    [3, 4, 6],
    [3, 4, 6],
    [4, 5, 7],
    [4, 5, 8],
    [4, 6, 9],
    [5, 7, 10],
    [6, 8, 11],
    [6, 8, 13],
    [7, 10, 14],
    [8, 11, 16],
    [9, 12, 18],
    [10, 13, 20],
    [11, 15, 23],
    [13, 17, 25],
];

/// By what an edge is smoothed.
pub(super) struct Limits {
    across: Eight,
    along: Eight,
    /// Up to how far apart both sides are for three samples of each to be smoothed.
    near: Eight,
    farthest: [u8; 3],
}

impl Limits {
    /// Those between blocks that are `coarseness` coarse in the mean, or `None` where
    /// nothing is smoothed.
    pub(super) fn of(coarseness: i32, more: [i32; 2]) -> Option<Self> {
        let [one, other] = more.map(|more| (coarseness + more).clamp(0, 51) as usize);
        let (across, along) = (ACROSS[one], ALONG[other]);
        let all = |limit: u8| Eight::all(limit.into());
        let farthest = one.checked_sub(FIRST).map_or([0; 3], |at| FARTHEST[at]);
        (across > 0 && along > 0).then(|| Self {
            across: all(across),
            along: all(along),
            near: all((across >> 2) + 2),
            farthest,
        })
    }

    /// Smooths the samples on both sides of an edge, four of each, the first four along it
    /// and the others as strongly as `two` say. `None` where none of them changes.
    #[inline(always)]
    pub(super) fn smoothed(&self, eight: [Eight; 8], two: [u8; 2]) -> Option<[Eight; 8]> {
        let are_there = are_near(self, &eight);
        if are_there.is_nothing() {
            return None;
        }
        if two[0] == 4 {
            return Some(firm(eight, (self, are_there)));
        }
        let far = two.map(|strength| match strength {
            1..=3 => self.farthest[usize::from(strength) - 1].into(),
            _ => -1,
        });
        let most = Eight::of(&std::array::from_fn(|nth| far[nth / 4]));
        let are_there = are_there.only(most.over(Eight::all(-1)));
        Some(soft(eight, (self, are_there), most))
    }
}

/// Which samples are to be smoothed.
#[inline(always)]
fn are_near(limits: &Limits, eight: &[Eight; 8]) -> Eight {
    let [_, _, before, last, first, after, ..] = *eight;
    let far = |one: Eight, other: Eight| one.minus(other).size();
    let is_near = limits.across.over(far(last, first));
    let is_near = is_near.only(limits.along.over(far(before, last)));
    is_near.only(limits.along.over(far(after, first)))
}

/// One or two samples of each side change, by `most` at most.
#[inline(always)]
fn soft(eight: [Eight; 8], (limits, are_there): (&Limits, Eight), most: Eight) -> [Eight; 8] {
    let [far, third, before, last, first, after, other, end] = eight;
    let none = Eight::all(0);
    let calm = limits.along.over(third.minus(last).size());
    let calm_after = limits.along.over(other.minus(first).size());
    let held = |more: Eight, most: Eight| more.least(most).most(none.minus(most));
    // Each of the two that are true is one below nothing.
    let widest = most.minus(calm).minus(calm_after);
    let gap = first.minus(last).raised(2).plus(before.minus(after));
    let more = held(gap.plus(Eight::all(4)).lowered(3), widest).only(are_there);
    let middle = last.middle(first);
    let toward = |outer: Eight, own: Eight, is_calm: Eight| {
        let more = outer.plus(middle).minus(own.plus(own)).lowered(1);
        own.plus(held(more, most).only(are_there.only(is_calm)))
    };
    let within = |sample: Eight| sample.least(Eight::all(255)).most(none);
    [
        far,
        third,
        toward(third, before, calm),
        within(last.plus(more)),
        within(first.minus(more)),
        toward(other, after, calm_after),
        other,
        end,
    ]
}

/// Three samples of each side may change.
#[inline(always)]
fn firm(eight: [Eight; 8], (limits, are_there): (&Limits, Eight)) -> [Eight; 8] {
    let [far, third, before, last, first, after, other, end] = eight;
    let is_close = limits.near.over(last.minus(first).size());
    let calm = |third: Eight, last: Eight| {
        let is_calm = limits.along.over(third.minus(last).size());
        [is_calm.only(is_close), are_there]
    };
    let [a, b, c] = firm_side(
        [far, third, before, last],
        [first, after],
        calm(third, last),
    );
    let [d, e, f] = firm_side(
        [end, other, after, first],
        [last, before],
        calm(other, first),
    );
    [far, a, b, c, f, e, d, end]
}

/// The three nearest samples of a side, from the farthest on: all change where they are
/// calm, and the last one elsewhere.
#[inline(always)]
fn firm_side(
    [far, third, before, last]: [Eight; 4],
    [first, after]: [Eight; 2],
    [is_calm, are_there]: [Eight; 2],
) -> [Eight; 3] {
    let mean = |sum: Eight, bits: i32| sum.plus(Eight::all(1 << (bits - 1))).lowered(bits);
    let three = before.plus(last).plus(first);
    let twice = |of: Eight| of.plus(of);
    let outer = mean(twice(far.plus(third)).plus(third).plus(three), 3);
    let next = mean(third.plus(three), 2);
    let nearest = mean(third.plus(twice(three)).plus(after), 3);
    let alone = mean(twice(before).plus(last).plus(after), 2);
    let all = are_there.only(is_calm);
    [
        third.replaced(outer, all),
        before.replaced(next, all),
        last.replaced(alone.replaced(nearest, is_calm), are_there),
    ]
}
