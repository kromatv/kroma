use super::super::testing::frame;
use super::*;

// The lines read of a channel whose lines have these depths, all as loud as
// they can be.
fn read(depths: &[u8], fields: &[(u32, u32)]) -> (Vec<f32>, usize) {
    let bytes = frame(fields, 64);
    let mut bits = Bits::at(&bytes, 0);
    let mut channel = Channel {
        span: 0..depths.len(),
        ..Channel::default()
    };
    channel.allocation.depths[..depths.len()].copy_from_slice(depths);
    Mantissas::default().read(&mut bits, &mut channel, None);
    (channel.lines[..depths.len()].to_vec(), bits.passed())
}

fn parts(levels: f32, parts: &[i32]) -> Vec<f32> {
    parts.iter().map(|part| *part as f32 / levels).collect()
}

#[test]
fn the_coarsest_lines_share_a_number_by_threes() {
    let three = read(&[1; 4], &[(2 * 9 + 3, 5), (26, 5)]);
    let five = read(&[2; 4], &[(4 * 25 + 5 + 2, 7), (0, 7)]);

    assert_eq!(three, (parts(3.0, &[2, 0, -2, 2]), 10));
    assert_eq!(five, (parts(5.0, &[4, -2, 0, -4]), 14));
}

#[test]
fn eleven_levels_come_by_twos() {
    let eleven = read(&[4; 3], &[(10 * 11 + 5, 7), (0, 7)]);

    assert_eq!(eleven, (parts(11.0, &[10, 0, -10]), 14));
}

#[test]
fn lines_of_other_depths_may_come_in_between() {
    let mixed = read(&[1, 3, 1, 5, 1, 1], &[(5, 5), (6, 3), (14, 4), (13, 5)]);

    let expected = [
        parts(3.0, &[-2]),
        parts(7.0, &[6]),
        parts(3.0, &[0]),
        parts(15.0, &[14]),
        parts(3.0, &[2, 0]),
    ];
    assert_eq!(mixed, (expected.concat(), 17));
}

#[test]
fn deeper_lines_are_numbers_of_their_own() {
    let deep = read(
        &[6, 6, 14, 15],
        &[(0b01000, 5), (0b11000, 5), (1 << 13, 14), (1, 16)],
    );

    assert_eq!(deep, (vec![0.5, -0.5, -1.0, 1.0 / 32_768.0], 40));
}

#[test]
fn each_line_is_halved_as_its_exponent_says_and_there_is_nothing_around() {
    let bytes = frame(&[(0b01000, 5), (0b01000, 5)], 8);
    let mut channel = Channel {
        span: 2..4,
        ..Channel::default()
    };
    channel.lines.fill(9.0);
    channel.allocation.depths[2..4].fill(6);
    channel.exponents[3] = 24;

    Mantissas::default().read(&mut Bits::at(&bytes, 0), &mut channel, None);

    assert_eq!(channel.lines[..5], [0.0, 0.0, 0.5, 0.5 / 16_777_216.0, 0.0]);
    assert_eq!(channel.lines[255], 0.0);
}

#[test]
fn a_line_that_was_given_no_bits_is_noise_where_there_is_any() {
    let mut channel = Channel {
        span: 0..250,
        ..Channel::default()
    };

    let mut read = |noise: Option<&mut Noise>| {
        Mantissas::default().read(&mut Bits::at(&[0; 8], 0), &mut channel, noise);
        channel.lines[..250]
            .iter()
            .map(|line| line.abs())
            .fold(0.0, f32::max)
    };

    assert_eq!(read(None), 0.0);
    let loudest = read(Some(&mut Noise::default()));
    assert!((0.65..=Noise::LOUDEST).contains(&loudest), "{loudest}");
}

#[test]
fn each_exponent_halves_a_line_once_more() {
    for (at, left) in halved().into_iter().enumerate() {
        assert_eq!(left, 0.5f32.powi(at as i32));
    }
}
