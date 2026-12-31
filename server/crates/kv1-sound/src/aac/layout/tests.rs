use super::*;
use crate::bits::testing::written;

fn places(config: &[u8]) -> Vec<Place> {
    let elements = elements(&mut Bits::at(config, 0)).expect("elements");
    elements
        .iter()
        .flat_map(|element| element.places)
        .copied()
        .collect()
}

// Low complexity at 48 kHz, its channels told one by one: how many elements there are in
// front, at the sides and behind, how many for the bass, and each of them.
fn told([front, side, back, low]: [u32; 4], each: &[(u32, u32)]) -> Vec<u8> {
    let head = [(2, 5), (3, 4), (0, 4), (0, 3), (0, 4), (1, 2), (3, 4)];
    let counts = [(front, 4), (side, 4), (back, 4), (low, 2), (1, 3), (0, 4)];
    const MIXED_DOWN: [(u32, u32); 4] = [(0, 1), (0, 1), (1, 1), (0, 3)];
    written(&[&head[..], &counts, &MIXED_DOWN, each, &[(0, 4)]].concat())
}

#[test]
fn a_usual_set_of_channels_goes_by_its_number() {
    let eight = places(&[0x11, 0xB8]);

    let around = [AroundLeft, AroundRight, FarLeft, FarRight, Bass];
    assert_eq!(eight, [&[Middle, Left, Right], &around[..]].concat());
}

#[test]
fn channels_told_one_by_one_have_the_places_they_are_told() {
    const FIRST: [(u32, u32); 2] = [(PAIR, 1), (0, 4)];
    const NEXT: [(u32, u32); 2] = [(PAIR, 1), (1, 4)];
    const LAST: [(u32, u32); 2] = [(PAIR, 1), (2, 4)];
    let eight = [&FIRST[..], &NEXT, &LAST, &[(ALONE, 1), (0, 4), (0, 4)]].concat();
    let six = [&FIRST[..], &NEXT, &[(0, 4)]].concat();

    let eight = places(&told([1, 1, 2, 1], &eight));
    let six = places(&told([1, 0, 1, 1], &six));

    let far = [FarLeft, FarRight, Behind, Bass];
    assert_eq!(
        eight,
        [&[Left, Right, AroundLeft, AroundRight], &far[..]].concat()
    );
    assert_eq!(six, [Left, Right, AroundLeft, AroundRight, Bass]);
}

#[test]
fn the_bass_is_where_ffmpeg_puts_it() {
    let by_ffmpeg = [0x11, 0x80, 0x04, 0xC8, 0x44, 0x00, 0x20, 0x00, 0xC4, 0x0D];

    assert_eq!(
        places(&by_ffmpeg),
        [Left, Right, Middle, Bass, AroundLeft, AroundRight]
    );
}

#[test]
fn all_that_is_told_of_the_channels_is_passed() {
    let config = told([1, 0, 0, 1], &[(PAIR, 1), (0, 4), (0, 4)]);
    let mut bits = Bits::at(&config, 16);

    let listed = listed(&mut bits);

    assert_eq!(listed.len(), 2);
    assert_eq!(bits.passed(), 16 + 10 + 21 + 6 + 9 + 4);
}
