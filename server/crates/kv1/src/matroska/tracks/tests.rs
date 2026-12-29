use super::super::testing::{element, value};
use super::*;

const SCALE: u32 = 1000;

fn picture(codec: &[u8], more: &[Vec<u8>]) -> Vec<u8> {
    let entry = [
        value(0xD7, 1),
        value(0x83, 1),
        element(0x86, &[codec]),
        more.concat(),
    ];
    element(0xAE, &[&entry.concat()])
}

fn sound(codec: &[u8], more: &[Vec<u8>]) -> Vec<u8> {
    let entry = [
        value(0xD7, 2),
        value(0x83, 2),
        element(0x86, &[codec]),
        more.concat(),
    ];
    element(0xAE, &[&entry.concat()])
}

fn one(entry: Vec<u8>) -> Track {
    tracks(&entry, SCALE).pop().expect("a track")
}

fn decimal(id: u64, value: f64) -> Vec<u8> {
    element(id, &[&value.to_be_bytes()])
}

fn packed(kind: u64, left_out: &[u8]) -> Vec<u8> {
    let packing = element(
        0x5034,
        &[&value(0x4254, kind), &element(0x4255, &[left_out])],
    );
    element(0x6D80, &[&element(0x6240, &[&packing])])
}

#[test]
fn each_codec_is_known_by_its_name() {
    let of = |name: &[u8]| one(picture(name, &[])).codec;

    assert_eq!(of(b"V_MPEGH/ISO/HEVC"), Codec::H265);
    assert_eq!(of(b"V_AV1"), Codec::Av1);
    assert_eq!(of(b"A_AAC/MPEG4/LC"), Codec::Aac);
    assert_eq!(of(b"A_EAC3\0"), Codec::Eac3);
    assert_eq!(of(b"A_EAC3X"), Codec::Other);
}

#[test]
fn a_picture_says_how_large_it_is() {
    let size = element(0xE0, &[&value(0xB0, 3840), &value(0xBA, 1604)]);

    let track = one(picture(b"V_AV1", &[size]));

    assert_eq!((track.kind, track.size), (Kind::Picture, (3840, 1604)));
}

#[test]
fn sound_says_its_rate_and_its_channels() {
    let heard = element(0xE1, &[&decimal(0xB5, 44_100.0), &value(0x9F, 6)]);

    let track = one(sound(b"A_AC3", &[heard]));

    assert_eq!(
        (track.kind, track.rate, track.channels),
        (Kind::Sound, 44_100, 6)
    );
}

#[test]
fn sound_told_nothing_of_is_what_the_format_says_it_is() {
    let track = one(sound(b"A_AC3", &[]));

    assert_eq!((track.rate, track.channels), (8000, 1));
}

#[test]
fn a_delay_of_the_codec_is_told_in_ticks() {
    let track = one(sound(b"A_AAC", &[value(0x56AA, 21_333_333)]));

    assert_eq!(track.late, 21);
}

#[test]
fn what_every_frame_leaves_out_is_kept_to_be_put_back() {
    let track = one(sound(b"A_AC3", &[packed(3, &[0x0B, 0x77])]));

    assert_eq!((track.codec, track.prefix), (Codec::Ac3, vec![0x0B, 0x77]));
}

#[test]
fn a_track_squeezed_in_another_way_is_of_no_known_codec() {
    const ZLIB: u64 = 0;

    assert_eq!(
        one(sound(b"A_AC3", &[packed(ZLIB, &[])])).codec,
        Codec::Other
    );
}

#[test]
fn a_track_of_subtitles_is_neither_picture_nor_sound() {
    let entry = element(0xAE, &[&value(0xD7, 3), &value(0x83, 17)]);

    assert_eq!(one(entry).kind, Kind::Neither);
}

#[test]
fn colours_go_on_in_a_box_of_their_own() {
    let colours = [
        value(0x55BB, 9),
        value(0x55BA, 16),
        value(0x55B1, 9),
        value(0x55B9, 1),
    ];
    let size = element(0xE0, &[&element(0x55B0, &[&colours.concat()])]);

    let track = one(picture(b"V_MPEGH/ISO/HEVC", &[size]));

    assert_eq!(track.described, b"\0\0\0\x13colrnclx\0\x09\0\x10\0\x09\0");
}

#[test]
fn the_light_of_a_film_and_of_the_screen_it_was_made_on_go_on_as_well() {
    let points = [
        0x55D1, 0x55D2, 0x55D3, 0x55D4, 0x55D5, 0x55D6, 0x55D7, 0x55D8,
    ];
    let points = points.map(|id| decimal(id, 0.5)).concat();
    let screen = [points, decimal(0x55D9, 1000.0), decimal(0x55DA, 0.0001)].concat();
    let colour = [
        value(0x55BC, 800),
        value(0x55BD, 200),
        element(0x55D0, &[&screen]),
    ];
    let size = element(0xE0, &[&element(0x55B0, &[&colour.concat()])]);

    let track = one(picture(b"V_MPEGH/ISO/HEVC", &[size]));

    let mut told = b"\0\0\0\x0cclli\x03\x20\0\xC8\0\0\0\x20mdcv".to_vec();
    told.extend([0x61, 0xA8].repeat(8));
    told.extend(10_000_000u32.to_be_bytes());
    told.extend(1u32.to_be_bytes());
    assert_eq!(track.described, told);
}

#[test]
fn a_dolby_vision_record_goes_on_under_its_own_name() {
    let kind = u64::from(u32::from_be_bytes(*b"dvcC"));
    let mapping = element(
        0x41E4,
        &[&value(0x41E7, kind), &element(0x41ED, &[&[1, 0, 16]])],
    );
    let other = element(0x41E4, &[&value(0x41E7, 4), &element(0x41ED, &[&[9]])]);

    let track = one(picture(b"V_MPEGH/ISO/HEVC", &[other, mapping]));

    assert_eq!(track.described, b"\0\0\0\x0bdvcC\x01\0\x10");
}

#[test]
fn a_rate_is_read_in_either_of_its_sizes_and_in_no_other() {
    let told = |rate: &[u8]| {
        one(sound(
            b"A_AC3",
            &[element(0xE1, &[&element(0xB5, &[rate])])],
        ))
    };

    assert_eq!(told(&44_100_f32.to_be_bytes()).rate, 44_100);
    assert_eq!(told(&44_100_f64.to_be_bytes()).rate, 44_100);
    assert_eq!(told(&[1, 2, 3]).rate, 0);
}

#[test]
fn a_language_that_is_no_code_is_none() {
    let of = |said: &[u8]| one(sound(b"A_AC3", &[element(0x22_B59C, &[said])])).language;

    assert_eq!(of(b"fre"), *b"fre");
    assert_eq!((of(b"F"), of(b"FRE")), (NO_LANGUAGE, NO_LANGUAGE));
}
