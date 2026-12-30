use super::scale::{Scale, plain, quantised};
use super::{MOST, Samples, Turns, aim};
use crate::coarser::step;
use crate::tree::{Block, Square};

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
    let len = 1 << (2 * size);
    let was = noise(1 << size);
    let [mut between, mut coefficients, mut is] = [[0; MOST]; 3];
    turn.there(&was, [&mut between, &mut coefficients]);
    let has_any = quantised(&mut coefficients[..len], step(coarseness));
    let scale = Scale::new(coarseness, 8, size);
    coefficients[..len]
        .iter_mut()
        .for_each(|level| *level = scale.of(*level));
    turn.back(&coefficients, 8, [&mut between, &mut is]);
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
    let mut coefficients = [0; 16];
    coefficients[..4].copy_from_slice(&[11, -11, 13, -33]);

    let has_any = quantised(&mut coefficients, 20.0);

    assert!(has_any);
    assert_eq!(coefficients[..4], [0, 0, 1, -2]);
    assert!(!quantised(&mut [11; 8], 20.0));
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
fn blocks_that_tell_together_how_coarse_they_are_come_to_what_the_last_is() {
    let block = |at: [i16; 2], coarseness: i8| {
        let mut block = Block::default();
        block.square = Square {
            at,
            size: 3,
            depth: 0,
        };
        block.coarseness = coarseness;
        block
    };
    let mut blocks = [
        block([0, 0], 20),
        block([8, 0], 24),
        block([16, 0], 30),
        block([24, 0], 50),
    ];

    aim(&mut blocks, 4);

    assert_eq!(blocks.map(|block| block.aim), [34, 34, 51, 51]);
}
