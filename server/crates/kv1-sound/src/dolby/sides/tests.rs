use super::super::testing::frame;
use super::*;

fn channels() -> [Channel; COUNT] {
    let mut channels: [Channel; COUNT] = Default::default();
    channels[1].lines.fill(3.0);
    channels[2].lines.fill(1.0);
    (channels[1].span, channels[2].span) = (0..253, 0..200);
    channels
}

// How many flags are read, and the lines that were given back.
fn join(starts: (Option<usize>, Option<usize>)) -> (usize, Vec<usize>) {
    let bytes = frame(&[(0b1011, 4)], 8);
    let mut bits = Bits::at(&bytes, 0);
    let mut sides = Sides::default();
    let mut channels = channels();

    sides.read(&mut bits, starts);
    sides.join(&mut channels);

    let lines = channels[1].lines.iter().zip(&channels[2].lines).enumerate();
    let given = lines.filter(|(_, (one, other))| (**one, **other) == (4.0, 2.0));
    (bits.passed(), given.map(|(line, _)| line).collect())
}

fn lines(ends: &[(usize, usize)]) -> Vec<usize> {
    ends.iter().flat_map(|(start, end)| *start..*end).collect()
}

#[test]
fn lines_coded_as_middle_and_side_are_given_back_as_far_as_both_channels_go() {
    assert_eq!(join((None, None)), (4, lines(&[(13, 25), (37, 200)])));
}

#[test]
fn there_are_fewer_flags_where_high_lines_are_shared() {
    assert_eq!(join((Some(37), None)), (2, lines(&[(13, 25)])));
    assert_eq!(join((Some(49), None)), (3, lines(&[(13, 25), (37, 61)])));
    assert_eq!(join((Some(61), None)), (3, lines(&[(13, 25), (37, 61)])));
    assert_eq!(
        join((Some(73), Some(49))),
        (4, lines(&[(13, 25), (37, 200)]))
    );
}

#[test]
fn lines_that_are_made_leave_three_flags_or_four() {
    assert_eq!(join((None, Some(37))).0, 3);
    assert_eq!(join((None, Some(61))).0, 3);
    assert_eq!(join((None, Some(73))).0, 4);
}
