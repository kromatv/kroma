use super::super::retime::testing::shift_at;
use super::testing::{
    PICTURE_BYTES, Picture, Shown, ends_where_its_boxes_end, fragment, key, picture, picture_bytes,
    shown, sound_bytes, sounds,
};
use super::*;

const OPENING: [Picture; 9] = [
    key(1, 2000),
    picture(1, 0),
    picture(1, 0),
    picture(997, 997),
    picture(1000, 5000),
    picture(1000, 2000),
    picture(1000, 0),
    key(1000, 3000),
    picture(1000, 0),
];

const KEPT: [usize; 6] = [0, 4, 5, 6, 7, 8];

fn opening() -> Vec<u8> {
    fragment(0, &OPENING)
}

fn payloads(segment: &[u8]) -> Vec<Vec<u8>> {
    shown(segment)
        .into_iter()
        .map(|shown| shown.payload)
        .collect()
}

fn clock(shown: &Shown) -> (i64, i64) {
    (shown.decoded, shown.presented)
}

fn answering_from(first: u64) -> Answer {
    Answer {
        key: "itA:copy:0:a0".to_string(),
        shift: shift_at(0),
        first,
    }
}

#[test]
fn the_pictures_shown_before_the_keyframe_a_segment_opens_on_are_dropped() {
    let served = without_leading_pictures(opening());

    assert_eq!(payloads(&served), KEPT.map(picture_bytes));
}

#[test]
fn every_picture_kept_is_decoded_and_shown_when_it_was_before() {
    let before = shown(&opening());

    let after = shown(&without_leading_pictures(opening()));

    let kept: Vec<(i64, i64)> = KEPT.iter().map(|&index| clock(&before[index])).collect();
    assert_eq!(after.iter().map(clock).collect::<Vec<_>>(), kept);
}

#[test]
fn the_sound_after_the_pictures_is_still_found_where_the_fragment_says() {
    let served = without_leading_pictures(opening());

    assert_eq!(sounds(&served), (0..3).map(sound_bytes).collect::<Vec<_>>());
}

#[test]
fn the_segment_is_as_long_as_the_boxes_it_still_holds() {
    let original = opening();

    let served = without_leading_pictures(original.clone());

    assert!(ends_where_its_boxes_end(&served));
    assert_eq!(served.len(), original.len() - 3 * (ENTRY + PICTURE_BYTES));
}

#[test]
fn a_keyframe_further_in_keeps_the_pictures_shown_before_it() {
    let served = without_leading_pictures(opening());

    assert_eq!(payloads(&served).last(), Some(&picture_bytes(8)));
}

#[test]
fn signed_composition_offsets_are_read_as_signed() {
    let signed = fragment(
        1,
        &[key(1000, 0), picture(1000, -2000), picture(1000, 1000)],
    );

    let served = without_leading_pictures(signed);

    assert_eq!(payloads(&served), [0, 2].map(picture_bytes));
}

#[test]
fn a_segment_that_opens_on_a_closed_group_is_served_byte_for_byte() {
    let closed = fragment(0, &[key(1000, 1000), picture(1000, 3000), picture(1000, 0)]);

    let served = without_leading_pictures(closed.clone());

    assert_eq!(served, closed);
}

#[test]
fn a_segment_that_does_not_open_on_a_keyframe_is_served_as_it_came() {
    let cut = fragment(0, &[picture(1000, 2000), picture(1000, 0)]);

    let served = without_leading_pictures(cut.clone());

    assert_eq!(served, cut);
}

#[test]
fn a_segment_holding_two_fragments_is_served_as_it_came() {
    let twice = [opening(), opening()].concat();

    let served = without_leading_pictures(twice.clone());

    assert_eq!(served, twice);
}

#[test]
fn a_fragment_not_addressed_from_its_moof_alone_is_served_as_it_came() {
    for (flags, value) in [(7, 0x01), (5, 0x00)] {
        let mut based = opening();
        let tfhd = based
            .windows(4)
            .position(|kind| kind == b"tfhd")
            .expect("a track header");
        based[tfhd + flags] = value;

        let served = without_leading_pictures(based.clone());

        assert_eq!(served, based);
    }
}

#[test]
fn bytes_that_are_not_a_segment_are_handed_back_untouched() {
    let served = without_leading_pictures(b"not a segment".to_vec());

    assert_eq!(served, b"not a segment");
}

#[test]
fn only_the_first_segment_of_a_session_loses_its_leading_pictures() {
    let first = opened(opening(), Some(0), None);

    let later = opened(opening(), Some(1), None);

    assert_eq!(payloads(&first), KEPT.map(picture_bytes));
    assert_eq!(later, opening());
}

#[test]
fn a_sibling_answering_a_key_strips_the_segment_its_cut_begins_on() {
    let answer = answering_from(2);

    let first = opened(opening(), Some(2), Some(&answer));

    let before = opened(opening(), Some(0), Some(&answer));
    assert_eq!(payloads(&first), KEPT.map(picture_bytes));
    assert_eq!(before, opening());
}

#[test]
fn the_init_segment_is_never_taken_for_the_first_one() {
    let served = opened(b"init".to_vec(), None, None);

    assert_eq!(served, b"init");
}
