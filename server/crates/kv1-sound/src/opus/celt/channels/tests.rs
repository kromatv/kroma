use std::f32::consts::FRAC_1_SQRT_2;

use super::*;

const MIDDLE: [f32; 2] = [0.6, 0.8];

#[test]
fn a_left_and_a_right_come_out_as_loud_as_each_other() {
    let (mut first, mut second) = (MIDDLE, [-0.8, 0.6]);

    set_apart(&mut first, &mut second, 1.0);

    let near = |lines: [f32; 2], expected: [f32; 2]| {
        let mut both = lines.into_iter().zip(expected);
        both.all(|(line, expected)| (line - expected * FRAC_1_SQRT_2).abs() < 1e-6)
    };
    assert!(near(first, [1.4, 0.2]), "{first:?}");
    assert!(near(second, [-0.2, 1.4]), "{second:?}");
}

#[test]
fn two_channels_of_which_one_would_be_silent_are_alike() {
    let (mut first, mut second) = (MIDDLE, MIDDLE);

    set_apart(&mut first, &mut second, 1.0);

    assert_eq!((first, second), (MIDDLE, MIDDLE));
}
