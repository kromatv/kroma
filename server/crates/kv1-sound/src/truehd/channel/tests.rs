use super::*;
use crate::bits::testing::written;

const ALL: MayChange = MayChange::ALL;

fn changed(fields: &[(u32, u32)]) -> Option<(Coding, usize)> {
    let bytes = written(fields);
    let mut bits = Bits::at(&bytes, 0);
    let mut coding = Coding::PLAIN;
    coding.change(&mut bits, ALL)?;
    Some((coding, bits.passed()))
}

fn samples<const N: usize>(
    coding: &Coding,
    unused: u32,
    fields: &[(u32, u32)],
) -> Option<[i32; N]> {
    let bytes = written(fields);
    let mut bits = Bits::at(&bytes, 0);
    let reading = coding.reading(unused)?;
    let mut samples = [0; N];
    for sample in &mut samples {
        *sample = reading.sample(&mut bits)?;
    }
    Some(samples)
}

fn by_book(book: u32, low: u32) -> Coding {
    Coding {
        book,
        low,
        ..Coding::PLAIN
    }
}

#[test]
fn a_sample_may_be_written_as_it_is() {
    let fields = [(0x80_0005, 24), (0x7F_FFFF, 24)];

    assert_eq!(samples(&Coding::PLAIN, 0, &fields), Some([5, -1]));
    assert_eq!(
        samples(&by_book(0, 4), 1, &[(0b111, 3), (0, 3)]),
        Some([6, -8])
    );
    assert_eq!(samples(&by_book(0, 0), 0, &[]), Some([0; 3]));
}

#[test]
fn a_book_has_the_shortest_words_for_what_is_likely() {
    let far = [(1, 9), (1, 3), (0b011, 3), (0b0101, 4), (0b0_1000_0001, 9)];

    let first = [&[(0b100, 3), (0b111, 3)][..], &far].concat();
    assert_eq!(
        samples(&by_book(1, 0), 0, &first),
        Some([-2, 1, -9, -3, 2, 3, 8])
    );
    let second = [&[(0b10, 2), (0b11, 2)][..], &far].concat();
    assert_eq!(
        samples(&by_book(2, 0), 0, &second),
        Some([-1, 0, -8, -2, 1, 2, 7])
    );
    let third = [&[(0b1, 1)][..], &far].concat();
    assert_eq!(
        samples(&by_book(3, 0), 0, &third),
        Some([0, -7, -1, 1, 2, 7])
    );
}

#[test]
fn a_sample_of_a_book_has_low_bits_of_its_own() {
    let coding = Coding {
        offset: 10,
        ..by_book(3, 3)
    };

    assert_eq!(
        samples(&coding, 0, &[(1, 1), (0, 3), (1, 1), (7, 3)]),
        Some([6, 13])
    );
    assert_eq!(samples(&coding, 1, &[(1, 1), (3, 2)]), Some([22]));
}

#[test]
fn what_is_in_no_book_is_refused() {
    assert_eq!(samples::<1>(&by_book(1, 0), 0, &[(0, 16)]), None);
    assert_eq!(samples::<1>(&by_book(1, 3), 4, &[(0, 16)]), None);
    assert_eq!(samples::<1>(&by_book(0, 25), 0, &[(0, 32)]), None);
}

#[test]
fn a_channel_is_foretold_from_its_sound() {
    let from_sound = [
        (1, 1),
        (2, 4),
        (1, 4),
        (3, 5),
        (1, 3),
        (2, 3),
        (0b111, 3),
        (0, 1),
    ];
    let rest = [(0, 1), (1, 1), (0x7FFF, 15), (1, 2), (4, 5)];
    let (mut coding, passed) = changed(&[&from_sound[..], &rest].concat()).expect("a coding");
    let mut channel = Channel::default();

    let mut samples = [16, 0, 1, 0];
    channel.add_foretold(&mut coding, 0, &mut samples);

    assert_eq!(
        (passed, coding.offset, coding.book, coding.low),
        (48, -1, 1, 4)
    );
    assert_eq!(samples, [16, 32, 49, 66]);
    let mut more = [0, 0];
    channel.add_foretold(&mut coding, 2, &mut more);
    assert_eq!(more, [80, 92]);
}

#[test]
fn a_channel_is_foretold_from_how_far_off_it_was() {
    let from_errors = [(0, 1), (1, 1), (1, 4), (0, 4), (2, 5), (0, 3), (1, 2)];
    let state = [(1, 1), (4, 4), (1, 4), (0b0101, 4)];
    let rest = [(0, 1), (0, 2), (24, 5)];
    let (mut coding, _) = changed(&[&from_errors[..], &state, &rest].concat()).expect("a coding");
    let mut channel = Channel::default();

    let mut samples = [1, 2, 3];
    channel.add_foretold(&mut coding, 0, &mut samples);

    assert_eq!(samples, [11, 3, 5]);
    let mut more = [0, 0];
    channel.add_foretold(&mut coding, 0, &mut more);
    assert_eq!(more, [3, 0]);
}

#[test]
fn a_way_to_foretell_that_no_coder_writes_is_refused() {
    let from_sound = |order, width, up| {
        changed(&[
            (1, 1),
            (order, 4),
            (0, 4),
            (width, 5),
            (up, 3),
            (0, 32),
            (0, 32),
            (0, 32),
            (0, 32),
            (0, 32),
        ])
    };

    assert!(from_sound(8, 16, 0).is_some());
    assert_eq!(from_sound(9, 1, 0), None);
    assert_eq!(from_sound(1, 0, 0), None);
    assert_eq!(from_sound(1, 14, 3), None);
    assert_eq!(
        changed(&[(1, 1), (1, 4), (0, 4), (1, 5), (0, 3), (0, 1), (1, 1)]),
        None
    );
    assert_eq!(
        changed(&[(0, 1), (1, 1), (5, 4), (0, 4), (1, 5), (0, 32)]),
        None
    );
}

#[test]
fn a_channel_may_be_foretold_from_nothing_at_all() {
    let from_sound = [(1, 1), (0, 4)];
    let from_errors = [
        (1, 1),
        (1, 4),
        (0, 4),
        (1, 5),
        (0, 3),
        (0, 1),
        (1, 1),
        (0, 4),
        (9, 4),
    ];
    let rest = [(0, 1), (0, 2), (24, 5)];

    let (coding, _) = changed(&[&from_sound[..], &from_errors, &rest].concat()).expect("a coding");

    assert_eq!(coding.from_sound, Foretold::NOTHING);
    assert_eq!(coding.errors, Some([0; ERRORS]));
}
