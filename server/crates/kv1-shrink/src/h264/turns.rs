//! From samples to coefficients and back, a square of eight samples a side at a time: as
//! one, or as four squares of four.

use crate::lanes::Eight;

/// Rows of eight.
pub(crate) type Rows = [Eight; 8];

/// Turns two squares of four that lie side by side over.
#[inline(always)]
fn turned_fours(rows: [Eight; 4]) -> [Eight; 4] {
    let [upper, lower] = [rows[0].woven(rows[1]), rows[2].woven(rows[3])];
    let first = upper[0].woven_pairs(lower[0]);
    let second = upper[1].woven_pairs(lower[1]);
    let [one, two] = first[0].woven_halves(second[0]);
    let [three, four] = first[1].woven_halves(second[1]);
    [one, two, three, four]
}

#[inline(always)]
fn halves(rows: &Rows) -> [[Eight; 4]; 2] {
    let [a, b, c, d, e, f, g, h] = *rows;
    [[a, b, c, d], [e, f, g, h]]
}

#[inline(always)]
fn joined([[a, b, c, d], [e, f, g, h]]: [[Eight; 4]; 2]) -> Rows {
    [a, b, c, d, e, f, g, h]
}

/// What samples the coefficients of two squares of four add up to, 64 times as large.
#[inline(always)]
pub(crate) fn two_back(rows: [Eight; 4]) -> [Eight; 4] {
    even_back(turned_fours(even_back(turned_fours(rows))))
}

/// The coefficients of two squares of four.
#[inline(always)]
pub(crate) fn two_there(rows: [Eight; 4]) -> [Eight; 4] {
    #[inline(always)]
    fn along([a, b, c, d]: [Eight; 4]) -> [Eight; 4] {
        let [far, near] = [a.plus(d), b.plus(c)];
        let [wide, slim] = [a.minus(d), b.minus(c)];
        [
            far.plus(near),
            wide.plus(wide).plus(slim),
            far.minus(near),
            wide.minus(slim.plus(slim)),
        ]
    }
    turned_fours(along(turned_fours(along(rows))))
}

pub(crate) fn four_back(rows: &Rows) -> Rows {
    joined(halves(rows).map(two_back))
}

pub(crate) fn four_there(rows: &Rows) -> Rows {
    joined(halves(rows).map(two_there))
}

/// Half of each.
#[inline(always)]
fn half(of: Eight) -> Eight {
    of.lowered(1)
}

/// What the four even coefficients of eight add up to.
#[inline(always)]
fn even_back([a, b, c, d]: [Eight; 4]) -> [Eight; 4] {
    let [sum, gap] = [a.plus(c), a.minus(c)];
    let less = half(b).minus(d);
    let more = half(d).plus(b);
    [
        sum.plus(more),
        gap.plus(less),
        gap.minus(less),
        sum.minus(more),
    ]
}

/// What the four odd ones add up to.
#[inline(always)]
fn odd_back([a, b, c, d]: [Eight; 4]) -> [Eight; 4] {
    let one = c.minus(b).minus(d).minus(half(d));
    let two = a.plus(d).minus(b).minus(half(b));
    let three = d.minus(a).plus(c).plus(half(c));
    let four = b.plus(c).plus(a).plus(half(a));
    [
        four.minus(one.lowered(2)),
        two.lowered(2).minus(three),
        three.lowered(2).plus(two),
        four.lowered(2).plus(one),
    ]
}

/// What samples the coefficients of a square of eight add up to, 64 times as large.
pub(crate) fn one_back(rows: &Rows) -> Rows {
    #[inline(always)]
    fn along([a, b, c, d, e, f, g, h]: Rows) -> Rows {
        let [even, odd] = [even_back([a, c, e, g]), odd_back([b, d, f, h])];
        std::array::from_fn(|nth| match nth {
            0..4 => even[nth].plus(odd[nth]),
            _ => even[7 - nth].minus(odd[7 - nth]),
        })
    }
    along(Eight::turned(along(Eight::turned(*rows))))
}

/// The coefficients of a square of eight.
pub(crate) fn one_there(rows: &Rows) -> Rows {
    #[inline(always)]
    fn along(row: Rows) -> Rows {
        let sum = |nth: usize| row[nth].plus(row[7 - nth]);
        let gap = |nth: usize| row[nth].minus(row[7 - nth]);
        let [outer, inner] = [sum(0).plus(sum(3)), sum(1).plus(sum(2))];
        let [wide, slim] = [sum(0).minus(sum(3)), sum(1).minus(sum(2))];
        let gaps = [gap(0), gap(1), gap(2), gap(3)];
        let more = gaps.map(|gap| gap.plus(half(gap)));
        let one = gaps[1].plus(gaps[2]).plus(more[0]);
        let two = gaps[0].minus(gaps[3]).minus(more[2]);
        let three = gaps[0].plus(gaps[3]).minus(more[1]);
        let four = gaps[1].minus(gaps[2]).plus(more[3]);
        [
            outer.plus(inner),
            one.plus(four.lowered(2)),
            wide.plus(half(slim)),
            two.plus(three.lowered(2)),
            outer.minus(inner),
            three.minus(two.lowered(2)),
            half(wide).minus(slim),
            one.lowered(2).minus(four),
        ]
    }
    along(Eight::turned(along(Eight::turned(*rows))))
}

/// The sums and gaps of sixteen, which lie in rows of four.
pub(crate) fn evens(sixteen: &mut [i32; 16]) {
    let mut along = |step: usize, next: usize| {
        for row in 0..4 {
            let at = |nth: usize| row * next + nth * step;
            let [a, b, c, d] = [0, 1, 2, 3].map(|nth| sixteen[at(nth)]);
            let [far, near, wide, slim] = [a + d, b + c, a - d, b - c];
            sixteen[at(0)] = far + near;
            sixteen[at(1)] = wide + slim;
            sixteen[at(2)] = far - near;
            sixteen[at(3)] = wide - slim;
        }
    };
    along(1, 4);
    along(4, 1);
}
