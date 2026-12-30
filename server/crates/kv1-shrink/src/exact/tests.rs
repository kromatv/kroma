use super::scale::{Scale, plain, quantised};
use super::{MOST, Samples, Turns};
use crate::coarser::{UP_ALONE, step};

const KINDS: [(u32, bool); 5] = [(2, false), (3, false), (4, false), (5, false), (2, true)];

fn noise(side: usize) -> Samples {
    let mut samples = [0; MOST];
    for (at, sample) in samples[..side * side].iter_mut().enumerate() {
        *sample = (at * at * 7919 % 511) as i16 - 255;
    }
    samples
}

/// How far the samples of a block are from what they were once its levels were
/// `coarseness` coarse.
fn farthest((size, is_in_sines): (u32, bool), coarseness: i32) -> i16 {
    let turns = Turns::new();
    let turn = turns.of(size, is_in_sines);
    let (side, len) = (1 << size, 1 << (2 * size));
    let was = noise(1 << size);
    let [mut between, mut coefficients, mut is] = [[0; MOST]; 3];
    turn.there(&was, side, [&mut between, &mut coefficients]);
    let by = (step(coarseness), UP_ALONE);
    let has_any = quantised(&mut coefficients, (side, side), by);
    let scale = Scale::new(coarseness, 8, size);
    coefficients[..len]
        .iter_mut()
        .for_each(|level| *level = scale.of(*level));
    turn.back((&coefficients, side), 8, [&mut between, &mut is]);
    assert!(has_any);
    let apart = was.iter().zip(&is).map(|(was, is)| (was - is).abs());
    apart.max().unwrap_or_default()
}

#[test]
fn a_block_whose_levels_are_fine_is_what_it_was() {
    let farthest = KINDS.map(|kind| farthest(kind, 4));

    assert!(
        farthest.iter().all(|farthest| *farthest <= 8),
        "{farthest:?}"
    );
}

#[test]
fn coarser_levels_are_farther_from_what_they_were() {
    for kind in KINDS {
        let [fine, coarse] = [22, 34].map(|coarseness| farthest(kind, coarseness));

        assert!((4..40).contains(&fine), "{kind:?}: {fine}");
        assert!((fine + 8..160).contains(&coarse), "{kind:?}: {coarse}");
    }
}

#[test]
fn nothing_is_left_of_what_is_under_a_part_of_a_step() {
    let mut coefficients = [0; MOST];
    coefficients[..4].copy_from_slice(&[11, -11, 13, -33]);

    let has_any = quantised(&mut coefficients, (4, 4), (20.0, UP_ALONE));

    assert!(has_any);
    assert_eq!(coefficients[..4], [0, 0, 1, -2]);
    assert!(!quantised(&mut [11; MOST], (4, 4), (20.0, UP_ALONE)));
}

#[test]
fn samples_told_as_they_are_come_back_by_their_depth() {
    let mut more = [0; 4];

    plain(&[4, -4, 2, 1], 8, &mut more);
    let eight = more;
    plain(&[4, -4, 2, 1], 10, &mut more);

    assert_eq!((eight, more), ([0; 4], [1, 0, 0, 0]));
}

#[test]
fn a_corner_of_the_coefficients_is_the_one_of_all_of_them() {
    let turns = Turns::new();
    for (size, reach) in [(4, 8), (5, 8), (5, 16)] {
        let (turn, side) = (turns.of(size, false), 1 << size);
        let was = noise(side);
        let [mut between, mut all, mut corner] = [[0; MOST]; 3];

        turn.there(&was, side, [&mut between, &mut all]);
        turn.there(&was, reach, [&mut between, &mut corner]);

        let is_near = |at: &usize| at % side < reach && at / side < reach;
        let near = (0..side * side).filter(is_near);
        assert!(near.clone().all(|at| all[at] == corner[at]), "{size}");
        assert!(near.clone().any(|at| all[at] != 0));
    }
}

#[test]
fn coefficients_of_a_corner_alone_add_what_they_do_among_all() {
    let turns = Turns::new();
    for (size, reach) in [(4, 8), (5, 8), (5, 16)] {
        let (turn, side) = (turns.of(size, false), 1 << size);
        let mut coefficients = noise(side);
        for (at, coefficient) in coefficients.iter_mut().enumerate() {
            if at % side >= reach || at / side >= reach {
                *coefficient = 0;
            }
        }
        let [mut between, mut all, mut corner] = [[0; MOST]; 3];

        turn.back((&coefficients, side), 10, [&mut between, &mut all]);
        turn.back((&coefficients, reach), 10, [&mut between, &mut corner]);

        assert!(all == corner, "{size}");
        assert!(all.iter().any(|sample| *sample != 0));
    }
}
