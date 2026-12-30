use super::*;
use crate::mp4::blank;

const WIDE: &[u8] = b"\0\0\0\x13colrnclx\0\x09\0\x10\0\x09\0";
const USUAL: &[u8] = b"\0\0\0\x13colrnclx\0\x01\0\x01\0\x01\0";
const TALL: &[u8] = b"\0\0\0\x10pasp\0\0\0\x04\0\0\0\x03";
const SQUARE: &[u8] = b"\0\0\0\x10pasp\0\0\0\x01\0\0\0\x01";

fn track(described: &[&[u8]]) -> Track {
    Track {
        described: described.concat(),
        ..blank()
    }
}

#[test]
fn a_part_that_comes_to_no_end_is_left_as_it_is() {
    let mut room = Room::default();

    assert!(unharmed(&mut room, |_| true));
    assert!(!unharmed(&mut room, |_| panic!("on purpose")));
}

#[test]
fn pictures_drawn_anew_say_the_colors_of_the_film() {
    let film = track(&[TALL, WIDE]);

    let silent = in_the_same_colors(&track(&[SQUARE]), &film);
    let telling = in_the_same_colors(&track(&[USUAL]), &film);
    let neither = in_the_same_colors(&track(&[SQUARE]), &track(&[SQUARE]));

    assert_eq!(silent.described, [SQUARE, WIDE].concat());
    assert_eq!(telling.described, USUAL);
    assert_eq!(neither.described, [SQUARE, USUAL].concat());
}
