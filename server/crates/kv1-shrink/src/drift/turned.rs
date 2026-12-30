use super::plane::{eight, four, put_eight, put_four};
use crate::lanes::Eight;

/// The coefficients of the low frequencies of a block, eight to a row.
pub(crate) type Coefficients = [i16; 64];

/// `value`, whose one is `1 << 15`.
const fn of_one(value: f64) -> i16 {
    (value * 32768.0 + 0.5) as i16
}

const HALF: i16 = 16384;
const FOUR: [i16; 2] = [of_one(0.653_281_482_4), of_one(0.270_598_050_1)];
const EVEN: i16 = of_one(0.353_553_390_6);
const EIGHT: [i16; 2] = [of_one(0.461_939_766_3), of_one(0.191_341_716_2)];
const ODD: [[i16; 4]; 4] = {
    const A: i16 = of_one(0.490_392_640_2);
    const B: i16 = of_one(0.415_734_806_2);
    const C: i16 = of_one(0.277_785_116_5);
    const D: i16 = of_one(0.097_545_161_0);
    [[A, B, C, D], [B, -D, -A, -C], [C, -A, D, B], [D, -C, B, -A]]
};

/// The first eight rows of the transform of sixteen, over its first eight samples.
const SIXTEEN: [[i16; 8]; 8] = [
    [8192; 8],
    [11529, 11086, 10217, 8956, 7350, 5461, 3363, 1136],
    [11363, 9633, 6436, 2260, -2260, -6436, -9633, -11363],
    [11086, 7350, 1136, -5461, -10217, -11529, -8956, -3363],
    [10703, 4433, -4433, -10703, -10703, -4433, 4433, 10703],
    [10217, 1136, -8956, -11086, -3363, 7350, 11529, 5461],
    [9633, -2260, -11363, -6436, 6436, 11363, 2260, -9633],
    [8956, -5461, -11086, 1136, 11529, 3363, -10217, -7350],
];

/// The coefficients of a block of `side` numbers at `at` of a plane, `STEP` apart. Of
/// one of sixteen, those of its low half.
#[inline(always)]
pub(crate) fn there<const STEP: usize>(
    (plane, stride, at): (&[i16], usize, usize),
    side: usize,
) -> Coefficients {
    let mut coefficients = [0; 64];
    let rows = match side {
        4 => {
            let rows = [0, 1, 2, 3].map(|row| four::<STEP>(plane, at + row * stride));
            let [a, b, c, d] = Eight::turned_four(four_there(Eight::turned_four(four_there(rows))));
            let [first, last] = [a.woven_halves(b)[0], c.woven_halves(d)[0]];
            first.put(&mut coefficients, 0);
            last.put(&mut coefficients, 8);
            return coefficients;
        }
        8 => std::array::from_fn(|row| eight::<STEP>(plane, at + row * stride)),
        _ => std::array::from_fn(|row| in_twos(plane, stride, at + 2 * row * stride)),
    };
    let rows = Eight::turned(eight_there(Eight::turned(eight_there(rows))));
    for (row, eight) in rows.into_iter().enumerate() {
        eight.put(&mut coefficients, 8 * row);
    }
    coefficients
}

/// Adds to the block what `coefficients` draw.
#[inline(always)]
pub(crate) fn back<const STEP: usize>(
    coefficients: &Coefficients,
    (plane, stride, at): (&mut [i16], usize, usize),
    side: usize,
) {
    if side == 4 {
        return back_in_four::<STEP>(coefficients, (plane, stride, at));
    }
    let rows = std::array::from_fn(|row| Eight::at(coefficients, 8 * row));
    if side == 8 {
        return add::<STEP>(
            Eight::turned(eight_back(Eight::turned(eight_back(rows)))),
            (plane, stride, at),
        );
    }
    let rows = sixteen_back(rows);
    for (half, rows) in rows.into_iter().enumerate() {
        for (side, rows) in sixteen_back(Eight::turned(rows)).into_iter().enumerate() {
            add::<STEP>(
                Eight::turned(rows),
                (plane, stride, at + 8 * half * stride + 8 * side),
            );
        }
    }
}

#[inline(always)]
fn back_in_four<const STEP: usize>(
    coefficients: &Coefficients,
    (plane, stride, at): (&mut [i16], usize, usize),
) {
    let [first, second] = [0, 8].map(|row| Eight::at(coefficients, row));
    let ([a, b], [c, d]) = (first.woven_halves(first), second.woven_halves(second));
    let rows = Eight::turned_four(four_back(Eight::turned_four(four_back([a, b, c, d]))));
    for (row, more) in rows.into_iter().enumerate() {
        let at = at + row * stride;
        put_four::<STEP>(plane, at, four::<STEP>(plane, at).plus(more));
    }
}

#[inline(always)]
fn add<const STEP: usize>(rows: [Eight; 8], (plane, stride, at): (&mut [i16], usize, usize)) {
    for (row, more) in rows.into_iter().enumerate() {
        let at = at + row * stride;
        put_eight::<STEP>(plane, at, eight::<STEP>(plane, at).plus(more));
    }
}

/// Eight numbers, each from two by two of the sixteen from `at` on and below them.
#[inline(always)]
fn in_twos(plane: &[i16], stride: usize, at: usize) -> Eight {
    let ones = Eight::all(1);
    let both = |at: usize| {
        Eight::at(plane, at)
            .plus(Eight::at(plane, at + stride))
            .sums(ones)
    };
    both(at).without(both(at + 8), 0).plus(ones).halved()
}

#[inline(always)]
fn by(number: Eight, share: i16) -> Eight {
    number.part(Eight::all(share))
}

#[inline(always)]
fn four_there([a, b, c, d]: [Eight; 4]) -> [Eight; 4] {
    let (outer, inner, far, near) = (a.plus(d), b.plus(c), a.minus(d), b.minus(c));
    [
        by(outer.plus(inner), HALF),
        by(far, FOUR[0]).plus(by(near, FOUR[1])),
        by(outer.minus(inner), HALF),
        by(far, FOUR[1]).minus(by(near, FOUR[0])),
    ]
}

#[inline(always)]
fn four_back([a, b, c, d]: [Eight; 4]) -> [Eight; 4] {
    let (outer, inner) = (by(a.plus(c), HALF), by(a.minus(c), HALF));
    let far = by(b, FOUR[0]).plus(by(d, FOUR[1]));
    let near = by(b, FOUR[1]).minus(by(d, FOUR[0]));
    [
        outer.plus(far),
        inner.plus(near),
        inner.minus(near),
        outer.minus(far),
    ]
}

#[inline(always)]
fn odd([a, b, c, d]: [Eight; 4]) -> [Eight; 4] {
    ODD.map(|[first, second, third, fourth]| {
        by(a, first)
            .plus(by(b, second))
            .plus(by(c, third).plus(by(d, fourth)))
    })
}

#[inline(always)]
fn eight_there([a, b, c, d, e, f, g, h]: [Eight; 8]) -> [Eight; 8] {
    let [first, second, third, fourth] = [a.plus(h), b.plus(g), c.plus(f), d.plus(e)];
    let [one, three, five, seven] = odd([a.minus(h), b.minus(g), c.minus(f), d.minus(e)]);
    let (outer, inner) = (first.plus(fourth), second.plus(third));
    let (far, near) = (first.minus(fourth), second.minus(third));
    [
        by(outer.plus(inner), EVEN),
        one,
        by(far, EIGHT[0]).plus(by(near, EIGHT[1])),
        three,
        by(outer.minus(inner), EVEN),
        five,
        by(far, EIGHT[1]).minus(by(near, EIGHT[0])),
        seven,
    ]
}

#[inline(always)]
fn eight_back([a, b, c, d, e, f, g, h]: [Eight; 8]) -> [Eight; 8] {
    let (outer, inner) = (by(a.plus(e), EVEN), by(a.minus(e), EVEN));
    let far = by(c, EIGHT[0]).plus(by(g, EIGHT[1]));
    let near = by(c, EIGHT[1]).minus(by(g, EIGHT[0]));
    let even = [
        outer.plus(far),
        inner.plus(near),
        inner.minus(near),
        outer.minus(far),
    ];
    let odd = odd([b, d, f, h]);
    std::array::from_fn(|at| {
        if at < 4 {
            even[at].plus(odd[at])
        } else {
            even[7 - at].minus(odd[7 - at])
        }
    })
}

/// The sixteen rows, by eights, that eight rows of low frequencies draw.
#[inline(always)]
fn sixteen_back(rows: [Eight; 8]) -> [[Eight; 8]; 2] {
    let sum = |at: usize, first: usize| {
        let share = |nth: usize| by(rows[first + 2 * nth], SIXTEEN[first + 2 * nth][at]);
        share(0).plus(share(1)).plus(share(2).plus(share(3)))
    };
    let halves: [[Eight; 2]; 8] = std::array::from_fn(|at| [sum(at, 0), sum(at, 1)]);
    [
        halves.map(|[even, odd]| even.plus(odd)),
        std::array::from_fn(|at| halves[7 - at][0].minus(halves[7 - at][1])),
    ]
}
