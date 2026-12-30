use super::{Chroma, Filter, From, Luma, Mover, Rect};
use crate::plane::Plane;
use crate::sets::Weight;

const SIZE: [usize; 2] = [64, 48];
const LUMA: [[i32; 8]; 4] = [
    [0, 0, 0, 64, 0, 0, 0, 0],
    [-1, 4, -10, 58, 17, -5, 1, 0],
    [-1, 4, -11, 40, 40, -11, 4, -1],
    [0, 1, -5, 17, 58, -10, 4, -1],
];
const CHROMA: [[i32; 8]; 8] = [
    [0, 0, 0, 64, 0, 0, 0, 0],
    [0, 0, -2, 58, 10, -2, 0, 0],
    [0, 0, -4, 54, 16, -2, 0, 0],
    [0, 0, -6, 46, 28, -4, 0, 0],
    [0, 0, -4, 36, 36, -4, 0, 0],
    [0, 0, -4, 28, 46, -6, 0, 0],
    [0, 0, -2, 16, 54, -4, 0, 0],
    [0, 0, -2, 10, 58, -2, 0, 0],
];

/// How much each sample counts, by how many of the steps between two it is for.
#[derive(Clone, Copy)]
struct Taps(&'static [[i32; 8]]);

impl Taps {
    /// How far a vector goes on one side: in steps, and in whole samples.
    fn split(self, vector: i16) -> (usize, i32) {
        let steps = self.0.len() as i32;
        let vector = i32::from(vector);
        (vector.rem_euclid(steps) as usize, vector.div_euclid(steps))
    }
}

/// A plane whose samples are often as dark or as bright as there are.
fn noise(seed: usize, depth: i32) -> Plane {
    let mut plane = Plane::new(SIZE);
    let most = (1 << depth) - 1;
    for (at, sample) in plane.each.iter_mut().enumerate() {
        let mixed = ((at + 7) * (2 * seed + 7919) % 104_729) as i32;
        *sample = (mixed % (3 * most) - most).clamp(0, most) as i16;
    }
    plane.repeat_edges();
    plane
}

/// The two planes of the chroma, or as many of the luma.
fn two(seed: usize, depth: i32) -> [Plane; 2] {
    [seed, seed + 10].map(|seed| noise(seed, depth))
}

/// A sample of fourteen bits, as the standard says it is found.
fn fine((taps, plane): (Taps, &Plane), at: [i32; 2], vector: [i16; 2], depth: i32) -> i32 {
    let moves = vector.map(|vector| taps.split(vector));
    let [part, under] = moves.map(|(steps, _)| taps.0[steps]);
    let [column, row] = [0, 1].map(|side| at[side] + moves[side].1 - 3);
    let sample = |nth: i32, line: i32| {
        let at = [column + nth, row + line];
        let within = [0, 1].map(|side| at[side].clamp(0, SIZE[side] as i32 - 1) as usize);
        i32::from(plane.each[plane.at(within)])
    };
    let along = |line: i32| {
        (0..8)
            .map(|nth| part[nth as usize] * sample(nth, line))
            .sum::<i32>()
    };
    let first = depth - 8;
    match moves.map(|(steps, _)| steps != 0) {
        [false, false] => sample(3, 3) << (14 - depth),
        [true, false] => along(3) >> first,
        [false, true] => {
            let sum: i32 = (0..8)
                .map(|line| under[line as usize] * sample(3, line))
                .sum();
            sum >> first
        }
        _ => {
            let sum: i32 = (0..8)
                .map(|line| under[line as usize] * (along(line) >> first))
                .sum();
            sum >> 6
        }
    }
}

/// The sample of the plane number `nth` the standard draws from one picture or two.
fn wanted((taps, nth): (Taps, usize), from: [Option<From>; 2], at: [i32; 2], depth: i32) -> i16 {
    let most = (1 << depth) - 1;
    let each: Vec<(i32, Option<Weight>)> = from
        .into_iter()
        .flatten()
        .map(|from| {
            (
                fine((taps, &from.planes[nth]), at, from.vector, depth),
                from.weight,
            )
        })
        .collect();
    let without = 14 - depth;
    let more = |weight: Weight| weight.more << (depth - 8);
    let sample = match each[..] {
        [(one, None)] => (one + (1 << (without - 1))) >> without,
        [(one, Some(weight))] => {
            let without = without + weight.parts;
            ((one * weight.by + (1 << (without - 1))) >> without) + more(weight)
        }
        [(one, Some(by)), (other, Some(by_other))] => {
            let without = without + by.parts;
            let sum = one * by.by + other * by_other.by;
            (sum + ((more(by) + more(by_other) + 1) << without)) >> (without + 1)
        }
        _ => (each[0].0 + each[1].0 + (1 << without)) >> (without + 1),
    };
    sample.clamp(0, most) as i16
}

fn check(from: [Option<From>; 2], part: Rect, depth: i32) {
    check_with::<Luma>(Taps(&LUMA), from, (part, depth));
    check_with::<Chroma>(Taps(&CHROMA), from, (part, depth));
}

fn check_with<F: Filter>(taps: Taps, from: [Option<From>; 2], (part, depth): (Rect, i32)) {
    let mut to = [(); 2].map(|()| Plane::new(SIZE));

    Mover::default().draw::<F>((&mut to, part), from, depth);

    for (plane, to) in to.iter().enumerate() {
        for nth in 0..part.size[0] * part.size[1] {
            let at = [
                part.at[0] + nth % part.size[0],
                part.at[1] + nth / part.size[0],
            ];
            let is = to.each[to.at(at)];
            let what = from.map(|from| from.map(|from| (from.vector, from.weight)));
            let at = at.map(|at| at as i32);
            let wanted = wanted((taps, plane), from, at, depth);
            assert_eq!(is, wanted, "{what:?} {at:?}");
        }
    }
}

#[test]
fn parts_are_drawn_as_the_standard_says_wherever_they_come_from() {
    for depth in [8, 10] {
        let planes = [1, 2].map(|seed| two(seed, depth));
        for way in 0..64i16 {
            let vectors = [[way & 7, way >> 3], [9 - way, 4 * way - 31]];
            let [one, other] = [0, 1].map(|nth| {
                Some(From {
                    planes: &planes[nth],
                    vector: vectors[nth],
                    weight: None,
                })
            });
            let part = Rect {
                at: [16, 8],
                size: [[8, 12], [32, 16], [4, 8]][way as usize % 3],
            };

            check([one, None], part, depth);
            check([None, other], part, depth);
            check([one, other], part, depth);
        }
    }
}

#[test]
fn pictures_that_weigh_more_or_less_are_drawn_so() {
    let weights = [(6, 80, -32), (6, 61, 11), (0, 1, 0), (0, -3, 127)];
    let [one, one_too, small, under] =
        weights.map(|(parts, by, more)| Some(Weight { parts, by, more }));
    let planes = [3, 4].map(|seed| two(seed, 10));
    let part = Rect {
        at: [0, 0],
        size: [16, 16],
    };

    for weights in [[one, one_too], [small, under]] {
        let [one, other] = [0, 1].map(|nth| {
            Some(From {
                planes: &planes[nth],
                vector: [[5, -2], [-8, 0]][nth],
                weight: weights[nth],
            })
        });

        check([one, None], part, 10);
        check([other, None], part, 10);
        check([one, other], part, 10);
    }
}

#[test]
fn what_lies_outside_a_picture_is_as_its_edge() {
    let planes = two(5, 10);
    let far = |vector: [i16; 2]| {
        Some(From {
            planes: &planes,
            vector,
            weight: None,
        })
    };
    let part = Rect {
        at: [48, 32],
        size: [16, 16],
    };

    for vector in [[2000, 1], [-2001, 3], [6, 3000], [0, -3003]] {
        check([far(vector), None], part, 10);
    }
}

#[test]
fn a_part_drawn_from_nothing_stays_as_it_is() {
    let mut to = [noise(6, 8)];
    let was = to[0].each.clone();
    let part = Rect {
        at: [0, 0],
        size: [8, 8],
    };

    Mover::default().draw::<Luma>((&mut to, part), [None, None], 8);

    assert!(to[0].each == was);
}
