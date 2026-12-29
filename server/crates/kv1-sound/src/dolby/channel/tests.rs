use super::super::testing::frame;
use super::*;

// Three changes in one number: how much more than two less each of them is.
const fn three(changes: [u32; 3]) -> (u32, u32) {
    (changes[0] * 25 + changes[1] * 5 + changes[2], 7)
}

fn read(channel: &mut Channel, fields: &[(u32, u32)], (at, strategy): (usize, u8)) -> usize {
    let bytes = frame(fields, 64);
    let mut bits = Bits::at(&bytes, 0);
    channel.read_exponents(&mut bits, (at, strategy));
    bits.passed()
}

fn exponents(span: Range<usize>, fields: &[(u32, u32)], how: (usize, u8)) -> (Vec<u8>, usize) {
    let mut channel = Channel {
        span: span.clone(),
        ..Channel::default()
    };
    let passed = read(&mut channel, fields, how);
    (channel.exponents[span].to_vec(), passed)
}

#[test]
fn a_channel_begins_with_an_exponent_and_goes_on_by_changes() {
    let fields = [(5, 4), three([4, 2, 0]), three([1, 2, 3]), (3, 2)];

    assert_eq!(
        exponents(0..7, &fields, (1, 1)),
        (vec![5, 7, 7, 5, 4, 4, 5], 20)
    );
}

#[test]
fn a_change_may_stand_for_two_or_four_lines() {
    let fields = [(5, 4), three([4, 2, 0]), (0, 2)];

    assert_eq!(
        exponents(0..7, &fields, (1, 2)),
        (vec![5, 7, 7, 7, 7, 5, 5], 13)
    );
    assert_eq!(
        exponents(0..13, &fields, (1, 3)),
        (vec![5, 7, 7, 7, 7, 7, 7, 7, 7, 5, 5, 5, 5], 13)
    );
}

#[test]
fn lines_that_do_not_fill_a_number_have_one_all_the_same() {
    let numbers = |strategy| (exponents(0..10, &[], (1, strategy)).1 - 6) / 7;

    assert_eq!([1, 2, 3].map(numbers), [3, 2, 1]);
}

#[test]
fn the_shared_channel_begins_with_a_change_from_twice_what_is_told() {
    let fields = [(6, 4), three([3, 2, 1]), three([2, 2, 0])];

    assert_eq!(
        exponents(37..49, &fields, (SHARED, 2)).0,
        [13, 13, 13, 13, 12, 12, 12, 12, 12, 12, 10, 10]
    );
    assert_eq!(exponents(37..49, &fields, (SHARED, 2)).1, 18);
}

#[test]
fn the_bass_always_has_two_numbers() {
    let fields = [(1, 4), three([4, 4, 4]), three([0, 0, 0])];

    assert_eq!(
        exponents(0..7, &fields, (BASS, 1)),
        (vec![1, 3, 5, 7, 5, 3, 1], 18)
    );
}

#[test]
fn nothing_is_read_where_the_exponents_stay() {
    let mut channel = Channel {
        span: 0..7,
        ..Channel::default()
    };
    read(&mut channel, &[(9, 4)], (1, 1));
    let before = channel.exponents;

    assert_eq!(read(&mut channel, &[(1, 4)], (1, 0)), 0);

    assert_eq!(channel.exponents, before);
}
