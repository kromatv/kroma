use std::f64::consts::PI;

use super::{Plane, Points, by_parts, pass};

/// How many times fewer points are left to turn after the two passes.
pub(super) const POINTS: usize = 15;

/// The passes by three and by five, for a transform of 15 times a power of two.
pub(super) struct Odd {
    threes: Vec<[Points; 2]>,
    fives: Vec<[Points; 4]>,
}

impl Odd {
    /// The passes over the `size` points that the passes by four leave, if they
    /// leave any that are not a power of two.
    pub(super) fn of(size: usize) -> Option<Self> {
        size.is_multiple_of(POINTS).then(|| Self {
            threes: pass(size),
            fives: pass(size / 3),
        })
    }

    pub(super) fn run(&self, points: &mut Plane, other: &mut Plane) {
        by_parts(&self.threes, (points, other), by_threes);
        by_parts(&self.fives, (other, points), by_fives);
    }
}

#[inline(always)]
fn by_threes(turns: &[Points; 2], [a, b, c]: [Points; 3]) -> [Points; 3] {
    let side = (PI / 3.0).sin() as f32;
    let (sum, apart) = (b.plus(c), b.minus(c).times(side).turned_a_quarter());
    let middle = a.minus(sum.times(0.5));
    [
        a.plus(sum),
        middle.minus(apart).turned(turns[0]),
        middle.plus(apart).turned(turns[1]),
    ]
}

#[inline(always)]
fn by_fives(turns: &[Points; 4], [a, b, c, d, e]: [Points; 5]) -> [Points; 5] {
    let [near, far] = [2.0 * PI / 5.0, 4.0 * PI / 5.0].map(|angle| angle.sin_cos());
    let [near_sin, near_cos] = [near.0 as f32, near.1 as f32];
    let [far_sin, far_cos] = [far.0 as f32, far.1 as f32];
    let (outer, inner) = (b.plus(e), c.plus(d));
    let (outer_apart, inner_apart) = (b.minus(e), c.minus(d));
    let first = a.plus(outer.times(near_cos)).plus(inner.times(far_cos));
    let second = a.plus(outer.times(far_cos)).plus(inner.times(near_cos));
    let first_apart = outer_apart.times(near_sin).plus(inner_apart.times(far_sin));
    let second_apart = outer_apart
        .times(far_sin)
        .minus(inner_apart.times(near_sin));
    let (first_apart, second_apart) = (
        first_apart.turned_a_quarter(),
        second_apart.turned_a_quarter(),
    );
    [
        a.plus(outer).plus(inner),
        first.minus(first_apart).turned(turns[0]),
        second.minus(second_apart).turned(turns[1]),
        second.plus(second_apart).turned(turns[2]),
        first.plus(first_apart).turned(turns[3]),
    ]
}
