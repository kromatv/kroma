use super::{A_LITTLE, Edges, Learn, OfChroma, Smoother};
use crate::plane::Plane;
use crate::tree::Square;
use crate::vectors::{Motion, Motions};

mod chroma;

const SIDE: usize = 64;
const LEAST: [i32; 52] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18,
    20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64,
];
const MOST: [i32; 54] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3,
    3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 24,
];

fn mixed(at: usize, seed: usize) -> usize {
    (at + 3) * (2 * seed + 7919) % 104_729
}

/// Blocks of eight samples a side that are nearly even, a little apart from each other,
/// and from the darkest or the lightest there are.
fn blocks(seed: usize, depth: i32) -> Plane {
    let lowest = [60, -12, 228][seed % 3];
    let highest = (1 << depth) - 1;
    let mut plane = Plane::new([SIDE; 2]);
    for at in 0..SIDE * SIDE {
        let [across, down] = [at % SIDE, at / SIDE];
        let block = mixed(down / 8 * 8 + across / 8, seed) % 23;
        let slope = (across % 8) * (mixed(across / 8 + down / 8, seed) % 3);
        let grain = mixed(at, seed) % [1, 1, 2, 5][mixed(down / 16, seed) % 4];
        let to = plane.at([across, down]);
        let sample = lowest + (block + slope + grain) as i32;
        plane.each[to] = (sample << (depth - 8)).clamp(0, highest) as i16;
    }
    plane
}

/// Edges as strong and blocks as coarse as they come.
fn any_edges(seed: usize) -> Edges {
    let mut edges = Edges::default();
    edges.begin([SIDE as i32; 2]);
    for (side, strengths) in edges.strengths.iter_mut().enumerate() {
        for (at, strength) in strengths.iter_mut().enumerate() {
            let is_edge = [at % (SIDE / 8), at / (SIDE / 8)][side] > 0;
            *strength = if is_edge {
                mixed(at, seed + side) as u8
            } else {
                0
            };
        }
    }
    for (nth, all) in edges.coarseness.iter_mut().enumerate() {
        for (at, coarseness) in all.iter_mut().enumerate() {
            *coarseness = 22 + (mixed(at, seed + nth) % 30) as i8;
        }
    }
    edges
}

/// Four lines across an edge, as the standard says they are smoothed.
struct Four {
    lines: [[i32; 8]; 4],
    least: i32,
    most: i32,
    highest: i32,
}

impl Four {
    fn smoothed(&self) -> [[i32; 8]; 4] {
        let bend = |line: usize, [a, b, c]: [usize; 3]| {
            let line = self.lines[line];
            (line[a] - 2 * line[b] + line[c]).abs()
        };
        let before = bend(0, [1, 2, 3]) + bend(3, [1, 2, 3]);
        let after = bend(0, [6, 5, 4]) + bend(3, [6, 5, 4]);
        if before + after >= self.least {
            return self.lines;
        }
        let is_even = |line: usize| {
            let [p3, .., p0, q0, _, _, q3] = self.lines[line];
            let both = bend(line, [1, 2, 3]) + bend(line, [6, 5, 4]);
            2 * both < self.least >> 2
                && (p3 - p0).abs() + (q0 - q3).abs() < self.least >> 3
                && (p0 - q0).abs() < (5 * self.most + 1) >> 1
        };
        let is_strong = is_even(0) && is_even(3);
        let further = [before, after].map(|bends| bends < (self.least + (self.least >> 1)) >> 3);
        self.lines.map(|line| {
            if is_strong {
                self.strongly(line)
            } else {
                self.a_little(line, further)
            }
        })
    }

    fn strongly(&self, line: [i32; 8]) -> [i32; 8] {
        let [p3, p2, p1, p0, q0, q1, q2, q3] = line;
        let far = 2 * self.most;
        [
            p3,
            ((2 * p3 + 3 * p2 + p1 + p0 + q0 + 4) >> 3).clamp(p2 - far, p2 + far),
            ((p2 + p1 + p0 + q0 + 2) >> 2).clamp(p1 - far, p1 + far),
            ((p2 + 2 * p1 + 2 * p0 + 2 * q0 + q1 + 4) >> 3).clamp(p0 - far, p0 + far),
            ((p1 + 2 * p0 + 2 * q0 + 2 * q1 + q2 + 4) >> 3).clamp(q0 - far, q0 + far),
            ((p0 + q0 + q1 + q2 + 2) >> 2).clamp(q1 - far, q1 + far),
            ((p0 + q0 + q1 + 3 * q2 + 2 * q3 + 4) >> 3).clamp(q2 - far, q2 + far),
            q3,
        ]
    }

    fn a_little(&self, line: [i32; 8], further: [bool; 2]) -> [i32; 8] {
        let [_, p2, p1, p0, q0, q1, q2, _] = line;
        let more = (9 * (q0 - p0) - 3 * (q1 - p1) + 8) >> 4;
        let mut smooth = line;
        if more.abs() >= 10 * self.most {
            return smooth;
        }
        let more = more.clamp(-self.most, self.most);
        let half = self.most >> 1;
        smooth[3] = (p0 + more).clamp(0, self.highest);
        smooth[4] = (q0 - more).clamp(0, self.highest);
        if further[0] {
            let less = ((((p2 + p0 + 1) >> 1) - p1 + more) >> 1).clamp(-half, half);
            smooth[2] = (p1 + less).clamp(0, self.highest);
        }
        if further[1] {
            let less = ((((q2 + q0 + 1) >> 1) - q1 - more) >> 1).clamp(-half, half);
            smooth[5] = (q1 + less).clamp(0, self.highest);
        }
        smooth
    }
}

/// How strongly the edge at a side of a square of four samples is smoothed in both
/// pictures.
fn strength(edges: &Edges, side: usize, [column, row]: [usize; 2]) -> u8 {
    let square = row / 2 * edges.size[0] + column / 2;
    let is_edge = [column, row][side].is_multiple_of(2);
    let half = [row, column][side] % 2;
    if is_edge {
        edges.strengths[side][square] >> (4 * half) & 15
    } else {
        0
    }
}

/// Smooths the edge at a side of a square of four samples as the standard says.
fn smooth_four(
    edges: &Edges,
    nth: usize,
    plane: &mut Plane,
    ([column, row], side): ([usize; 2], usize),
    by: Smoother,
) {
    let count = SIDE / 4;
    let strength = i32::from(strength(edges, side, [column, row]) >> (2 * nth) & 3).min(2);
    if strength == 0 {
        return;
    }
    let coarse = |column: usize, row: usize| {
        i32::from(edges.coarseness[nth][row / 2 * (count / 2) + column / 2])
    };
    let before = coarse(column - (1 - side), row - side);
    let coarseness = (coarse(column, row) + before + 1) >> 1;
    let begins = plane.at([4 * column, 4 * row]);
    let [across, along] = [[1, plane.stride], [plane.stride, 1]][side];
    let at = |line: usize, sample: usize| begins + line * along + sample * across - 4 * across;
    let least = LEAST[(coarseness + by.more[0]).clamp(0, 51) as usize];
    let most = MOST[(coarseness + 2 * (strength - 1) + by.more[1]).clamp(0, 53) as usize];
    let four = Four {
        lines: std::array::from_fn(|line| {
            std::array::from_fn(|sample| plane.each[at(line, sample)].into())
        }),
        least: least << (by.depth - 8),
        most: most << (by.depth - 8),
        highest: (1 << by.depth) - 1,
    };
    for (line, smooth) in four.smoothed().iter().enumerate() {
        for (sample, value) in smooth.iter().enumerate() {
            plane.each[at(line, sample)] = *value as i16;
        }
    }
}

#[test]
fn a_picture_is_smoothed_as_the_standard_says() {
    let mut changed = 0;
    for seed in 0..12 {
        let depth = [8, 10][seed % 2];
        let by = Smoother {
            depth,
            more: [[0, 0], [6, -4], [-6, 12]][seed % 3],
        };
        let edges = any_edges(seed);
        let was = blocks(seed, depth);
        for nth in 0..2 {
            let [mut is, mut wanted] = [was.clone(), was.clone()];

            edges.smooth(nth, &mut is, by);

            for side in 0..2 {
                for at in 0..(SIDE / 4) * (SIDE / 4) {
                    let square = [at % (SIDE / 4), at / (SIDE / 4)];
                    smooth_four(&edges, nth, &mut wanted, (square, side), by);
                }
            }
            assert!(is.each == wanted.each, "seed {seed}, picture {nth}");
            let both = is.each.iter().zip(&was.each);
            changed += both.filter(|(is, was)| is != was).count();
        }
    }
    assert!(changed > 10_000, "{changed}");
}

fn square(at: [i16; 2], size: u8) -> Square {
    Square { at, size, depth: 0 }
}

#[test]
fn an_edge_is_as_strong_as_what_lies_on_both_sides_of_it() {
    let mut edges = Edges::default();
    edges.begin([32, 16]);

    edges.square(square([0, 0], 3), false, [false, true]);
    edges.square(square([8, 0], 3), false, [false; 2]);
    edges.square(square([16, 0], 3), true, [false; 2]);
    edges.square(square([24, 0], 3), false, [false; 2]);
    edges.square(square([8, 8], 3), false, [true, false]);

    let at_left = |column: usize, row: usize| strength(&edges, 0, [column, row]);
    let above = |column: usize, row: usize| strength(&edges, 1, [column, row]);
    assert_eq!(
        [0, 2, 4, 6].map(|column| at_left(column, 1)),
        [0, 0b0100, 0b1010, 0b1010]
    );
    assert_eq!([0, 1, 2, 3].map(|column| above(column, 0)), [0; 4]);
    assert_eq!([2, 3].map(|column| above(column, 2)), [0b0001; 2]);

    edges.cut(8);

    assert_eq!(edges.strengths[1], [0; 8]);
    assert_eq!(strength(&edges, 0, [2, 1]), 0b0100);
}

#[test]
fn parts_that_move_together_have_no_edge_between_them() {
    let mut motions = Motions::default();
    motions.begin(1, [32, 32]);
    motions.lists = [vec![0], Vec::new()];
    let moving = |by: i16| {
        let mut motion = Motion::default();
        motion.vectors[0] = [by, 0];
        motion.lists = 1;
        motion
    };
    let mut edges = Edges::default();
    edges.begin([32, 32]);
    motions.keep([0, 0], [8, 8], moving(0));

    for by in [3, 4] {
        edges.part(([8, 0], [8, 8]), moving(by), &motions);

        let strengths = [0, 1].map(|row| strength(&edges, 0, [2, row]));
        assert_eq!(strengths, [if by > 3 { A_LITTLE } else { 0 }; 2]);
    }
}

#[test]
fn edges_past_the_end_of_a_plane_are_left_out() {
    let mut edges = Edges::default();
    edges.begin([SIDE as i32, 8 * SIDE as i32]);
    edges.coarseness[0].fill(40);
    edges.strengths[0].fill(u8::MAX);
    let mut small = Plane::new([SIDE, 8]);
    small.each.fill(9);
    let by = OfChroma {
        depth: 8,
        shift: 0,
        more: 0,
    };

    edges.smooth_chroma(0, &mut small, by);
    edges.strengths[1].fill(u8::MAX);
    let more = [0; 2];
    edges.smooth(0, &mut small, Smoother { depth: 8, more });

    assert!(small.each.iter().all(|sample| *sample == 9));
}
