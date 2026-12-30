use super::{MOST, SIDE, any_edges, blocks};
use crate::edges::{Edges, OfChroma};
use crate::plane::Plane;

/// How coarse the levels of the chroma are, by how coarse they are told to be, from 30 on.
const FROM_30: [i32; 14] = [29, 30, 31, 32, 33, 33, 34, 34, 35, 35, 36, 36, 37, 37];
const IS_STRONG: u8 = 0b10;

fn of_chroma(told: i32) -> i32 {
    match told {
        ..30 => told,
        30..=43 => FROM_30[(told - 30) as usize],
        _ => told - 6,
    }
}

/// Smooths the samples beside an edge at a place of the chroma, as the standard says.
fn smooth_one(
    (edges, nth): (&Edges, usize),
    plane: &mut Plane,
    (place, side): ([usize; 2], usize),
    by: OfChroma,
) {
    let across = SIDE / 8;
    let square = |[column, row]: [usize; 2]| row / 4 * across + column / 4;
    let mut before = place;
    before[side] -= 1;
    let [here, before] = [place, before].map(square);
    if edges.strengths[side][here] >> (2 * nth) & IS_STRONG == 0 {
        return;
    }
    let coarse = |square: usize| i32::from(edges.coarseness[nth][square]);
    let told = ((coarse(here) + coarse(before) + 1) >> 1) + by.shift;
    let most = MOST[(of_chroma(told) + 2 + by.more).clamp(0, 53) as usize] << (by.depth - 8);
    let at = plane.at(place);
    let step = [1, plane.stride][side];
    let [p1, p0, q0, q1] =
        [at - 2 * step, at - step, at, at + step].map(|at| i32::from(plane.each[at]));
    let more = ((((q0 - p0) << 2) + p1 - q1 + 4) >> 3).clamp(-most, most);
    let highest = (1 << by.depth) - 1;
    plane.each[at - step] = (p0 + more).clamp(0, highest) as i16;
    plane.each[at] = (q0 - more).clamp(0, highest) as i16;
}

/// The first quarter of [`blocks`], as large as a plane of the chroma.
fn colors(seed: usize, depth: i32) -> Plane {
    let blocks = blocks(seed, depth);
    let mut plane = Plane::new([SIDE / 2; 2]);
    for at in 0..SIDE * SIDE / 4 {
        let at = [at % (SIDE / 2), at / (SIDE / 2)];
        let to = plane.at(at);
        plane.each[to] = blocks.each[blocks.at(at)];
    }
    plane
}

#[test]
fn a_plane_of_the_chroma_is_smoothed_as_the_standard_says() {
    let mut changed = 0;
    for seed in 0..12 {
        let depth = [8, 10][seed % 2];
        let by = OfChroma {
            depth,
            shift: [0, -7, 5][seed % 3],
            more: [0, 6, -4][seed / 4],
        };
        let edges = any_edges(seed);
        let was = colors(seed, depth);
        for nth in 0..2 {
            let [mut is, mut wanted] = [was.clone(), was.clone()];

            edges.smooth_chroma(nth, &mut is, by);

            for side in 0..2 {
                for at in 0..SIDE * SIDE / 4 {
                    let place = [at % (SIDE / 2), at / (SIDE / 2)];
                    if place[side] > 0 && place[side].is_multiple_of(8) {
                        smooth_one((&edges, nth), &mut wanted, (place, side), by);
                    }
                }
            }
            assert!(is.each == wanted.each, "seed {seed}, picture {nth}");
            let both = is.each.iter().zip(&was.each);
            changed += both.filter(|(is, was)| is != was).count();
        }
    }
    assert!(changed > 2_000, "{changed}");
}
