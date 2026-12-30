use super::{From, Mover, Rect};
use crate::plane::Plane;
use crate::sets::Weight;

const SIZE: [usize; 2] = [64, 48];
const TAPS: [[i32; 8]; 4] = [
    [0, 0, 0, 64, 0, 0, 0, 0],
    [-1, 4, -10, 58, 17, -5, 1, 0],
    [-1, 4, -11, 40, 40, -11, 4, -1],
    [0, 1, -5, 17, 58, -10, 4, -1],
];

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

/// A sample of fourteen bits, as the standard says it is found.
fn fine(plane: &Plane, [across, down]: [i32; 2], vector: [i16; 2], depth: i32) -> i32 {
    let [part, under] = vector.map(|vector| TAPS[(vector & 3) as usize]);
    let begins = [across, down];
    let [column, row] = [0, 1].map(|side| begins[side] + i32::from(vector[side] >> 2) - 3);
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
    match vector.map(|vector| vector & 3 != 0) {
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

/// The sample the standard draws from one picture or two.
fn wanted(from: [Option<From>; 2], at: [i32; 2], depth: i32) -> i16 {
    let most = (1 << depth) - 1;
    let each: Vec<(i32, Option<Weight>)> = from
        .into_iter()
        .flatten()
        .map(|from| (fine(from.plane, at, from.vector, depth), from.weight))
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
    let mut to = Plane::new(SIZE);

    Mover::default().draw((&mut to, part), from, depth);

    for nth in 0..part.size[0] * part.size[1] {
        let at = [
            part.at[0] + nth % part.size[0],
            part.at[1] + nth / part.size[0],
        ];
        let is = to.each[to.at(at)];
        let what = from.map(|from| from.map(|from| (from.vector, from.weight)));
        assert_eq!(
            is,
            wanted(from, at.map(|at| at as i32), depth),
            "{what:?} {at:?}"
        );
    }
}

#[test]
fn parts_are_drawn_as_the_standard_says_wherever_they_come_from() {
    for depth in [8, 10] {
        let planes = [1, 2].map(|seed| noise(seed, depth));
        for way in 0..16i16 {
            let vectors = [[way & 3, way >> 2], [9 - way, 4 * way - 31]];
            let [one, other] = [0, 1].map(|nth| {
                Some(From {
                    plane: &planes[nth],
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
    let planes = [3, 4].map(|seed| noise(seed, 10));
    let part = Rect {
        at: [0, 0],
        size: [16, 16],
    };

    for weights in [[one, one_too], [small, under]] {
        let [one, other] = [0, 1].map(|nth| {
            Some(From {
                plane: &planes[nth],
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
    let plane = noise(5, 10);
    let far = |vector: [i16; 2]| {
        Some(From {
            plane: &plane,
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
    let mut to = noise(6, 8);
    let was = to.each.clone();
    let part = Rect {
        at: [0, 0],
        size: [8, 8],
    };

    Mover::default().draw((&mut to, part), [None, None], 8);

    assert!(to.each == was);
}
