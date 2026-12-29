use std::f64::consts::PI;

use super::super::testing::frame;
use super::*;

const WHOLE: f64 = 8_388_608.0;

fn bits(fields: &[(u32, u32)]) -> Vec<u8> {
    frame(fields, 64)
}

// A channel of so many lines, each of the depth told.
fn channel(depths: &[u8]) -> Channel {
    let mut channel = Channel {
        span: 0..depths.len(),
        ..Channel::default()
    };
    channel.allocation.depths[..depths.len()].copy_from_slice(depths);
    channel
}

#[test]
fn six_numbers_are_the_cosines_of_six_blocks() {
    let numbers = [900_000, -500_000, 300_000, 700_000, -200_000, 400_000];

    let blocks = blocks(numbers);

    for (at, block) in blocks.into_iter().enumerate() {
        let wave = |number: usize| (PI * (number * (2 * at + 1)) as f64 / 12.0).cos();
        let others = (1..6).map(|number| f64::from(numbers[number]) * wave(number));
        let expected = f64::from(numbers[0]) + 2f64.sqrt() * others.sum::<f64>();
        assert!(
            (f64::from(block) - expected).abs() < 6.0,
            "{at}: {block}, not {expected}"
        );
    }
}

// The value of each number a depth can hold with one gain, in order.
fn values(depth: usize, gain: usize) -> Vec<f64> {
    let width = WIDTHS[depth];
    let read = |fields: &[(u32, u32)]| {
        f64::from(number(&mut Bits::at(&bits(fields), 0), depth, gain)) / WHOLE
    };
    let small = width - gain;
    let half = 1u32 << (small - 1);
    let mut values: Vec<f64> = (0..1 << small)
        .filter(|at| gain == 0 || *at != half)
        .map(|at| read(&[(at, small as u32)]))
        .collect();
    if gain > 0 {
        let large = (width + gain - 2) as u32;
        values.extend((0..1 << large).map(|at| read(&[(half, small as u32), (at, large)])));
    }
    values.sort_by(f64::total_cmp);
    values
}

#[test]
fn numbers_are_as_far_from_zero_on_one_side_as_on_the_other() {
    for (depth, gain) in [(8, 1), (8, 2), (9, 1), (10, 2), (12, 1), (16, 2)] {
        let values = values(depth, gain);

        let mirrored = values.iter().rev().map(|value| -value);
        let far = values
            .iter()
            .zip(mirrored)
            .map(|(one, other)| (one - other).abs());
        assert!(
            far.fold(0.0, f64::max) < 0.0003,
            "{depth} {gain}: {values:?}"
        );
        assert!(values.iter().all(|value| value.abs() < 1.0));
    }
}

#[test]
fn numbers_without_a_gain_are_spread_evenly() {
    for (depth, levels) in [(8, 7.0), (9, 15.0), (12, 127.0)] {
        let values = values(depth, 0);

        let steps = values[1..].windows(2).map(|two| two[1] - two[0]);
        let far = steps
            .map(|step| (step - 2.0 / levels).abs())
            .fold(0.0, f64::max);
        assert!(far < 0.0002, "{depth}: {far}");
    }
}

#[test]
fn the_smallest_depths_are_places_in_a_table_of_six_blocks() {
    let bytes = bits(&[(0, 2), (3, 2), (5, 3), (511, 9), (1, 3)]);
    let mut channel = channel(&[1, 2, 7, 8]);

    read(
        &mut Bits::at(&bytes, 0),
        &mut channel,
        &mut Noise::default(),
    );

    let expected = |vector: [i16; 6]| blocks(vector.map(|number| i32::from(number) * 256));
    assert_eq!(channel.together[0], expected(VECTORS1[3]));
    assert_eq!(channel.together[1], expected(VECTORS2[5]));
    assert_eq!(channel.together[2], expected(VECTORS7[511]));
    let two_sevenths = channel.together[3].map(|block| f64::from(block) / WHOLE * 3.5);
    assert!(
        two_sevenths.iter().all(|one| (one - 1.0).abs() < 0.001),
        "{two_sevenths:?}"
    );
}

#[test]
fn gains_come_before_the_lines_in_ones_or_in_threes() {
    let gains = |mode, fields: &[(u32, u32)]| {
        let bytes = bits(fields);
        let mut bits = Bits::at(&bytes, 0);
        let gains = gains(&mut bits, &[8, 3, 11, 12, 16, 17], mode);
        (gains, bits.passed())
    };

    assert_eq!(gains(0, &[]), (vec![], 0));
    assert_eq!(gains(1, &[(1, 1), (0, 1)]), (vec![1, 0], 2));
    assert_eq!(
        gains(2, &[(1, 1), (0, 1), (1, 1), (1, 1)]),
        (vec![2, 0, 2, 2], 4)
    );
    assert_eq!(
        gains(3, &[(2 * 9 + 3 + 2, 5), (9, 5)]),
        (vec![2, 1, 2, 1, 0, 0], 10)
    );
}

#[test]
fn each_block_shows_its_own_of_the_six() {
    let mut channel = channel(&[8, 8]);
    channel.together[0] = [1, 2, 3, 4, 5, 6].map(|number| number << 20);
    channel.together[1] = channel.together[0];
    channel.exponents[1] = 2;
    channel.lines.fill(9.0);

    show(&mut channel, 3);

    assert_eq!(channel.lines[..3], [0.5, 0.125, 0.0]);
}

#[test]
fn a_line_that_was_given_no_bits_is_noise() {
    let mut channel = channel(&[0; 200]);

    read(
        &mut Bits::at(&[0; 8], 0),
        &mut channel,
        &mut Noise::default(),
    );

    let first = channel.together[..200]
        .iter()
        .flatten()
        .map(|number| f64::from(*number) / WHOLE);
    let power = first.map(|number| number * number).sum::<f64>() / 1200.0;
    assert!((power - 0.5).abs() < 0.05, "{power}");
}

#[test]
fn every_small_depth_has_a_table_of_its_own() {
    let firsts = (1..NUMBERS).map(|depth| vector(depth, 1));

    let tables = [
        VECTORS1[1],
        VECTORS2[1],
        VECTORS3[1],
        VECTORS4[1],
        VECTORS5[1],
        VECTORS6[1],
        VECTORS7[1],
    ];
    assert!(firsts.eq(tables.map(|vector| vector.map(|number| i32::from(number) * 256))));
}

#[test]
fn a_number_is_read_with_the_gain_that_came_first() {
    const NUMBER: (u32, u32) = (1, 2);
    let alone = |gain| number(&mut Bits::at(&bits(&[NUMBER]), 0), NUMBERS, gain);
    let bytes = bits(&[&[(1, 2), (1, 1)][..], &[NUMBER; 6]].concat());
    let mut channel = channel(&[NUMBERS as u8]);

    read(
        &mut Bits::at(&bytes, 0),
        &mut channel,
        &mut Noise::default(),
    );

    assert_eq!(channel.together[0], blocks([alone(1); 6]));
    assert_ne!(alone(1), alone(0));
}
