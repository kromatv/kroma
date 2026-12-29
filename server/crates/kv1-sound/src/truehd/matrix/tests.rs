use super::super::testing::stereo;
use super::*;
use crate::bits::testing::written;

fn matrix(fields: &[(u32, u32)], has_noise_channels: bool) -> (Option<Matrix>, usize) {
    let bytes = written(fields);
    let mut bits = Bits::at(&bytes, 0);
    let restart = Restart {
        has_noise_channels,
        ..stereo()
    };
    (Matrix::read(&mut bits, &restart), bits.passed())
}

// A half of the first channel, less one and a half of the second, and a quarter
// of the first noise.
fn mixing(has_low_bits: u32) -> Matrix {
    let fields = [
        (1, 4),
        (2, 4),
        (has_low_bits, 1),
        (1, 1),
        (0b0010, 4),
        (1, 1),
        (0b1010, 4),
        (1, 1),
        (1, 4),
        (0, 1),
    ];
    let (matrix, passed) = matrix(&fields, true);
    assert_eq!(passed, 25);
    matrix.expect("a matrix")
}

#[test]
fn channels_are_mixed_into_one_of_them() {
    let mut channels = [vec![100, -100], vec![10, 20], vec![4, 8], vec![999, 999]];

    mixing(0).mix(&mut channels, (&[0; MOST], &[0, 0]));

    assert_eq!(
        channels,
        [vec![100, -100], vec![36, -78], vec![4, 8], vec![999, 999]]
    );
}

#[test]
fn the_lowest_bits_are_left_out_or_held_apart() {
    let mut channels = [vec![100, -100], vec![10, 20], vec![4, 8], vec![0, 0]];
    let mut unused = [0; MOST];
    unused[1] = 3;

    mixing(1).mix(&mut channels, (&unused, &[1, 0]));

    assert!(mixing(1).has_low_bits && !mixing(0).has_low_bits);
    assert_eq!(channels[1], [33, -80]);
}

#[test]
fn what_a_channel_is_made_of_is_mixed_alike() {
    let mut rows = [[0.0; MOST]; MOST];
    rows[0][0] = 1.0;
    rows[1][1] = 2.0;

    mixing(0).combine(&mut rows);

    assert_eq!(
        (rows[0][..2].to_vec(), rows[1][..3].to_vec()),
        (vec![1.0, 0.0], vec![0.5, -3.0, 0.0])
    );
}

#[test]
fn noise_of_its_own_has_no_channels() {
    let fields = [(0, 4), (0, 4), (0, 1), (1, 1), (1, 2), (0, 1), (5, 4)];

    let (read, passed) = matrix(&fields, false);

    assert_eq!((read.is_some(), passed), (true, 17));
}

#[test]
fn what_no_coder_writes_is_refused() {
    assert_eq!(matrix(&[(2, 4), (0, 28)], true).0, None);
    assert_eq!(matrix(&[(0, 4), (15, 4), (0, 24)], true).0, None);
}
