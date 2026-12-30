use super::*;
use crate::track::testing::track;

const FOUR_BYTE_SIZES: u8 = 0xFF;

fn h264() -> Track {
    Track {
        config: vec![1, 0x64, 0, 0x28, FOUR_BYTE_SIZES],
        ..track(Codec::H264)
    }
}

fn h265() -> Track {
    let mut config = vec![0; 23];
    config[21] = FOUR_BYTE_SIZES;
    Track {
        config,
        ..track(Codec::H265)
    }
}

fn made_of(heads: &[u8]) -> Vec<u8> {
    heads
        .iter()
        .flat_map(|head| [0, 0, 0, 3, *head, 0, 0])
        .collect()
}

#[test]
fn an_h264_picture_stands_alone_with_a_set_before_it() {
    assert!(stands_alone(&h264(), &made_of(&[0x67, 0x68, 0x65])));
    assert!(stands_alone(&h264(), &made_of(&[0x06, 0x67, 0x65])));
}

#[test]
fn an_h264_picture_by_itself_leans_on_the_sets_before_it() {
    assert!(!stands_alone(&h264(), &made_of(&[0x06, 0x65])));
}

#[test]
fn an_h265_picture_stands_alone_with_a_set_before_it() {
    assert!(stands_alone(
        &h265(),
        &made_of(&[0x46, 0x40, 0x42, 0x44, 0x28])
    ));
    assert!(!stands_alone(&h265(), &made_of(&[0x46, 0x28])));
}

#[test]
fn a_picture_of_another_kind_needs_no_set() {
    assert!(stands_alone(&track(Codec::Av1), &[]));
}

#[test]
fn a_picture_cut_short_holds_no_set() {
    assert!(!stands_alone(&h264(), &[]));
    assert!(!stands_alone(&h264(), &[0, 0, 0, 9]));
}

#[test]
fn a_decoder_starts_at_an_h264_picture_that_clears_what_came_before() {
    assert!(starts_anew(&h264(), &made_of(&[0x09, 0x06, 0x65])));
    assert!(!starts_anew(
        &h264(),
        &made_of(&[0x09, 0x67, 0x68, 0x06, 0x41])
    ));
}

#[test]
fn a_decoder_starts_at_any_key_picture_of_another_kind() {
    assert!(starts_anew(&h265(), &made_of(&[0x2A])));
    assert!(starts_anew(&track(Codec::Av1), &[]));
}

#[test]
fn an_h265_picture_others_lean_back_on_is_made_one_that_begins_a_film() {
    let leaned_on = [32 << 1, 33 << 1, 21 << 1, 21 << 1];
    let mut picture = made_of(&leaned_on);

    begin_anew(&h265(), &mut picture);

    assert_eq!(picture, made_of(&[32 << 1, 33 << 1, 18 << 1, 18 << 1]));
}

#[test]
fn a_picture_that_begins_a_film_or_cannot_is_left_as_it_is() {
    let cases = [
        (h265(), made_of(&[32 << 1, 19 << 1])),
        (h264(), made_of(&[0x65, 21 << 1])),
        (h264(), made_of(&[0x41])),
        (track(Codec::Av1), made_of(&[21 << 1])),
    ];

    for (of, held) in cases {
        let mut picture = held.clone();

        begin_anew(&of, &mut picture);

        assert_eq!(picture, held);
    }
}
