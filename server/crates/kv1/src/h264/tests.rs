use super::*;
use crate::standing::{begin_anew, can_begin_anew, starts_anew};
use crate::track::Codec;
use crate::track::testing::track;

const FILM: &str = "1 1 1 1 011 0 1 1 1 1";
const PICTURES: &str = "1 1 0 0 1 1 1 000 1 1 1 0 0 0 1";
const PLAIN: u8 = 66;
const HIGH: u8 = 100;

/// The bytes that begin with the bits `spelled`.
fn bytes(spelled: &str) -> Vec<u8> {
    let bits: Vec<u8> = spelled.bytes().filter(|bit| *bit != b' ').collect();
    let byte = |bits: &[u8]| {
        let byte = bits.iter().fold(0, |byte, bit| (byte << 1) | (bit - b'0'));
        byte << (8 - bits.len())
    };
    bits.chunks(8).map(byte).collect()
}

fn unit(head: u8, spelled: &str) -> Vec<u8> {
    bits::kept_apart(&[vec![head], bytes(spelled)].concat())
}

fn sets((kind, film, pictures): (u8, &str, &str)) -> Vec<u8> {
    let film = [vec![0x67, kind, 0, 40], bytes(film)].concat();
    let pictures = unit(0x68, pictures);
    let mut config = vec![1, kind, 0, 40, 0xFF];
    for set in [film, pictures] {
        config.extend([1, 0, set.len() as u8]);
        config.extend(set);
    }
    config
}

fn of(config: Vec<u8>) -> Track {
    Track {
        config,
        ..track(Codec::H264)
    }
}

fn picture(units: &[Vec<u8>]) -> Vec<u8> {
    let sized = |unit: &Vec<u8>| [vec![0, 0, 0, unit.len() as u8], unit.clone()].concat();
    units.iter().flat_map(sized).collect()
}

fn anew(told: (u8, &str, &str), slice: Vec<u8>) -> Option<Vec<u8>> {
    begun_anew(&of(sets(told)), &picture(&[slice]))
}

#[test]
fn a_slice_is_made_one_of_a_picture_that_begins_a_film() {
    let one_more_one_less = |count: usize| format!("1{}", "010011".repeat(count / 2));
    let weighed = [
        "1 00100 1 1 1 0 1",
        "1 000010001",
        &one_more_one_less(16),
        "0000",
        &one_more_one_less(64),
        "00000",
        "1 1 1 1 0 1 1 1 1",
    ]
    .concat();
    let cases = [
        (
            "as plain as can be",
            (PLAIN, FILM, PICTURES),
            "1 0001000 1 0101 0110 0 1 110101 1",
            "1 0001000 1 0000 0001000 0000 00 1 110101 1",
        ),
        (
            "that ends with its byte, of a film of many pictures",
            (PLAIN, "1 0001101 1 1 1 0 1 1 1 1", PICTURES),
            "1 011 1 0101010101010101 0110 0 1 10100 00000001",
            "1 011 1 0000000000000000 0001000 0000 00 1 10100 00000001",
        ),
        (
            "drawn in whole bytes, smoothed as told",
            (PLAIN, FILM, "1 1 1 0 1 1 1 000 1 1 1 1 0 0 1"),
            "1 011 1 0101 0110 0 1 1 010 00100 10110101 1",
            "1 011 1 0000 1 0000 00 1 1 010 00100 111111 10110101 1",
        ),
        (
            "drawn in whole bytes, not smoothed",
            (PLAIN, FILM, "1 1 1 0 1 1 1 000 1 1 1 1 0 0 1"),
            "1 011 1 0101 0110 0 1 010 111111 10110101 1",
            "1 011 1 0000 1 0000 00 1 010 1111 10110101 1",
        ),
        (
            "of a film that may have halves, both told, sent again",
            (
                PLAIN,
                "1 1 1 1 1 0 1 1 0 0 1",
                "1 1 0 1 1 1 1 000 1 1 1 0 0 1 1",
            ),
            "1 011 1 0101 0 0110 00101 010 0 1 11 1",
            "1 011 1 0000 0 010 0000 1 010 00 1 11 1",
        ),
        (
            "told by how many came before",
            (
                PLAIN,
                "1 010 010 0 1 1 011 010 011 1 0 1 1 1 1",
                "1 1 0 1 1 1 1 000 1 1 1 0 0 0 1",
            ),
            "1 011 1 01011 010 011 0 1 11 1",
            "1 011 1 00000 010 1 1 00 1 11 1",
        ),
        (
            "told by a steady count",
            (PLAIN, "1 1 010 1 1 1 1 1 0 1 1 1 1", PICTURES),
            "1 011 1 0101 0 1 11 1",
            "1 011 1 0000 0001000 00 1 11 1",
        ),
        (
            "shown as they are decoded",
            (PLAIN, "1 1 011 1 0 1 1 1 1", PICTURES),
            "1 011 1 0101 0 1 11 1",
            "1 011 1 0000 0001000 00 1 11 1",
        ),
        (
            "that says which ones to forget",
            (PLAIN, FILM, PICTURES),
            "1 011 1 0101 0110 1 010 011 011 1 00100 1 1 00100 1 1 00101 1 00110 00111 1 1 1 11 1",
            "1 011 1 0000 1 0000 00 1 11 1",
        ),
        (
            "of colours as fine as light, each in planes of its own",
            (HIGH, &weighed, PICTURES),
            "1 011 1 10 0101 0110 0 1 11 1",
            "1 011 1 10 0000 0001000 0000 00 1 11 1",
        ),
        (
            "of coarser colours, weighed as usual",
            (HIGH, "1 010 1 1 0 1 00000000 1 1 1 1 0 1 1 1 1", PICTURES),
            "1 011 1 0101 0110 0 1 11 1",
            "1 011 1 0000 0001000 0000 00 1 11 1",
        ),
        (
            "of coarser colours, not weighed",
            (HIGH, "1 010 1 1 0 0 1 1 1 1 0 1 1 1 1", PICTURES),
            "1 011 1 0101 0110 0 1 11 1",
            "1 011 1 0000 0001000 0000 00 1 11 1",
        ),
    ];

    for (what, told, before, after) in cases {
        let made = anew(told, unit(0x41, before));

        assert_eq!(made, Some(picture(&[unit(0x65, after)])), "{what}");
    }
}

#[test]
fn a_slice_no_other_leans_on_says_nothing_of_what_to_forget() {
    let in_whole_bytes = "1 1 1 0 1 1 1 000 1 1 1 0 0 0 1";
    let slice = unit(0x01, "1 011 1 0101 0110 010 10110101 1");

    let made = anew((PLAIN, FILM, in_whole_bytes), slice);

    let after = unit(0x65, "1 011 1 0000 1 0000 00 010 11111 10110101 1");
    assert_eq!(made, Some(picture(&[after])));
}

#[test]
fn a_slice_no_head_brings_back_in_step_is_not_made_one() {
    let told = (PLAIN, FILM, PICTURES);
    let slices = [
        unit(0x01, "1 011 1 0101 0110 1 11 1"),
        unit(0x41, "1 011 1 0101 0110 1 010 1 1 1 11 1"),
    ];

    assert_eq!(slices.map(|slice| anew(told, slice)), [None, None]);
}

#[test]
fn the_sets_a_picture_comes_with_are_those_it_is_read_by() {
    let track = of(sets((PLAIN, FILM, PICTURES)));
    let wider = [vec![0x67, PLAIN, 0, 40], bytes("1 010 1 1 1 0 1 1 1 1")].concat();
    let beside = [vec![0x09, 0xF0], wider, unit(0x68, PICTURES)];
    let slice = unit(0x41, "1 011 1 01011 0110 0 1 11 1");

    let made = begun_anew(&track, &picture(&[&beside[..], &[slice]].concat()));

    let after = unit(0x65, "1 011 1 00000 0001000 0000 00 1 11 1");
    assert_eq!(made, Some(picture(&[&beside[..], &[after]].concat())));
}

#[test]
fn a_picture_that_leans_on_another_or_is_half_of_one_is_not_made_one() {
    let plain = (PLAIN, FILM, PICTURES);
    let of_halves = (PLAIN, "1 1 1 1 1 0 1 1 0 0 1", PICTURES);
    let in_groups = (PLAIN, FILM, "1 1 0 0 010 1 1 000 1 1 1 0 0 0 1");
    let too_wide = (PLAIN, "1 0001110 1 1 1 0 1 1 1 1", PICTURES);
    let cases = [
        (plain, "1 00110 1 0101 0110 0 1 11 1"),
        (plain, "1 1 1 0101 0110 0 1 11 1"),
        (plain, "1 011 010 0101 0110 0 1 11 1"),
        (of_halves, "1 011 1 0101 1 0 0110 0 1 11 1"),
        (in_groups, "1 011 1 0101 0110 0 1 11 1"),
        (too_wide, "1 011 1 0101 0110 0 1 11 1"),
        (plain, "1 011 1 01"),
        (plain, "0"),
    ];

    for (told, slice) in cases {
        assert_eq!(anew(told, unit(0x41, slice)), None, "{slice}");
    }
}

#[test]
fn sets_that_are_cut_short_are_none() {
    let config = sets((HIGH, FILM, PICTURES));
    let slice = picture(&[unit(0x41, "1 011 1 0101 0110 0 1 11 1")]);

    for len in 0..config.len() {
        assert_eq!(
            begun_anew(&of(config[..len].to_vec()), &slice),
            None,
            "{len}"
        );
    }
}

#[test]
fn a_unit_longer_than_its_size_can_say_is_none() {
    let mut config = sets((PLAIN, FILM, "1 1 1 0 1 1 1 000 1 1 1 0 0 0 1"));
    config[4] = 0xFC;
    let mut slice = unit(0x41, "1 011 1 0101 0110 0 1");
    slice.resize(255, 0xFF);
    let long = [vec![255], slice].concat();

    let made = [&long[..200], &long].map(|slice| begun_anew(&of(config.clone()), slice));

    assert_eq!(
        made.map(|made| made.map(|made| made.len())),
        [Some(201), None]
    );
}

#[test]
fn a_decoder_is_started_at_a_picture_once_it_is_made_one_of_its_own() {
    let track = of(sets((PLAIN, FILM, PICTURES)));
    let leans = picture(&[unit(0x41, "1 011 1 0101 0110 0 1 11 1")]);
    let is_half = picture(&[unit(0x41, "1 0")]);
    let mut made = leans.clone();

    begin_anew(&track, &mut made);

    assert_eq!(Some(&made), begun_anew(&track, &leans).as_ref());
    assert!(!starts_anew(&track, &leans) && starts_anew(&track, &made));
    assert!(can_begin_anew(&track, &leans) && !can_begin_anew(&track, &is_half));
}
