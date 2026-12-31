use super::*;
use crate::room::Place::{AroundLeft, AroundRight, Bass};

const MONO: [u8; 2] = [0x11, 0x88];
const PLAIN: [u8; 2] = [0x11, 0x90];
const CINEMA: [u8; 2] = [0x11, 0xB0];
// Its pairs are the first and the second in front and behind, its bass the fourth.
const LISTED: [u8; 10] = [0x11, 0x80, 0x04, 0xC8, 0x05, 0x01, 0x5C, 0xF8, 0x21, 0x10];

fn parts(config: &[u8]) -> (Parts, Vec<Place>) {
    Parts::of(&Stream::of(config).expect("a stream"))
}

// Where the first channel of each of `elements` is heard, in the order of a frame.
fn heard<const COUNT: usize>(
    config: &[u8],
    elements: [(u32, u32); COUNT],
) -> [Option<Place>; COUNT] {
    let (mut parts, places) = parts(config);
    elements.map(|element| Some(places[parts.take(element)?]))
}

#[test]
fn a_usual_set_goes_by_the_order_in_the_frame() {
    let elements = [(PAIR, 1), (ALONE, 3), (PAIR, 0), (LOW, 2), (PAIR, 2)];

    let heard = heard(&CINEMA, elements);

    assert_eq!(
        heard,
        [Some(Left), Some(Middle), Some(AroundLeft), Some(Bass), None]
    );
}

#[test]
fn channels_told_one_by_one_go_by_their_number() {
    let (_, places) = parts(&LISTED);
    let numbers: Vec<_> = Stream::of(&LISTED)
        .expect("a stream")
        .elements()
        .iter()
        .map(|element| (element.kind, element.nth))
        .collect();
    let [middle, front, around, bass] = numbers[..] else {
        panic!("{numbers:?}");
    };

    let heard = heard(&LISTED, [around, bass, front, middle, front]);

    assert_eq!(
        heard,
        [Some(AroundLeft), Some(Bass), Some(Left), Some(Middle), None]
    );
    assert_eq!(places.len(), 6);
    assert_eq!(places.last(), Some(&Bass));
    assert!(places.contains(&AroundRight));
}

#[test]
fn a_track_of_one_or_two_channels_may_turn_to_the_other() {
    let turned = [(PAIR, 0), (ALONE, 0), (PAIR, 0)];

    assert_eq!(heard(&MONO, turned), [Some(Left), Some(Middle), None]);
    assert_eq!(heard(&PLAIN, turned), [Some(Left), Some(Middle), None]);
    assert_eq!(parts(&CINEMA).1.len(), 6);
}

#[test]
fn a_bass_told_as_any_other_channel_is_the_bass() {
    let alone = [(ALONE, 0), (ALONE, 1), (ALONE, 2)];

    assert_eq!(heard(&CINEMA, alone), [Some(Middle), Some(Bass), None]);
}
