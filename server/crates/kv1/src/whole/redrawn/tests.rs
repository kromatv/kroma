use super::*;
use crate::mp4::in_fragments;

const KEY: &[u8] = &[0, 0, 0, 2, 0x65, 7];
const OTHER: &[u8] = &[0, 0, 0, 2, 0x41, 7];

fn drawn(fragments: &[&[&[u8]]]) -> Redrawn {
    Redrawn::read(in_fragments(fragments)).expect("pictures drawn anew")
}

#[test]
fn the_pictures_are_given_out_one_part_after_the_other() {
    let mut drawn = drawn(&[&[KEY, OTHER], &[KEY, OTHER, OTHER]]);

    assert_eq!(drawn.next(2), Some(vec![(true, KEY), (false, OTHER)]));
    assert_eq!(
        drawn.next(3),
        Some(vec![(true, KEY), (false, OTHER), (false, OTHER)])
    );
    assert_eq!(drawn.next(1), None);
}

#[test]
fn a_part_a_decoder_cannot_begin_with_is_none() {
    assert_eq!(drawn(&[&[OTHER, OTHER, KEY]]).next(2), None);
    assert_eq!(drawn(&[&[KEY, OTHER, OTHER]]).next(2), None);
    assert_eq!(drawn(&[&[KEY]]).next(0), None);
}

#[test]
fn what_is_no_such_film_is_none() {
    assert!(Redrawn::read(Vec::new()).is_none());
}
