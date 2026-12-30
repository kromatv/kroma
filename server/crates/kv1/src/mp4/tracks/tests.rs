use super::*;

fn boxed(name: &[u8; 4], content: &[u8]) -> Vec<u8> {
    let mut boxes = Writer::default();
    boxes.within(name, |boxes| boxes.bytes(content));
    boxes.into_bytes()
}

// An entry of sound in 6 channels at 48 kHz, of QuickTime's own kind where
// `version` is 1, with `held` after it.
fn entry(version: u16, held: &[u8]) -> Vec<u8> {
    let mut boxes = Writer::default();
    boxes.zeros(8);
    boxes.u16(version);
    boxes.zeros(6);
    boxes.u16(6);
    boxes.zeros(6);
    boxes.u32(48_000 << 16);
    boxes.zeros(if version == 1 { 16 } else { 0 });
    boxes.bytes(held);
    boxes.into_bytes()
}

fn decoder(object: u8) -> Vec<u8> {
    let stream = [3, 25, 0, 2, 0x80, 0, 0, 4, 17, object];
    let told = [&[0; 4][..], &stream, &[0; 12], &[5, 2, 0x11, 0x90]].concat();
    boxed(b"esds", &told)
}

// The edit list of a track, each of its edits how long it lasts and what of the
// track it begins with.
fn edited(version: u32, edits: &[(i64, i64)]) -> Vec<u8> {
    let mut boxes = Writer::default();
    boxes.u32(version << 24);
    boxes.u32(edits.len() as u32);
    for (lasting, taken) in edits {
        for value in [lasting, taken] {
            if version == 1 {
                boxes.u64(value.cast_unsigned())
            } else {
                boxes.u32(*value as u32)
            }
        }
        boxes.u32(1 << 16);
    }
    boxed(b"edts", &boxed(b"elst", &boxes.into_bytes()))
}

#[test]
fn sound_is_known_by_the_name_of_its_entry() {
    let track =
        |kind: &[u8; 4], held: &[u8]| sound(*kind, &entry(0, held)).map(|track| track.codec);

    assert_eq!(track(b"ac-3", &[]), Some(Codec::Ac3));
    assert_eq!(track(b"ec-3", &[]), Some(Codec::Eac3));
    assert_eq!(track(b"Opus", &boxed(b"dOps", &[0, 2])), Some(Codec::Opus));
    assert_eq!(track(b"fLaC", &boxed(b"dfLa", &[0; 38])), Some(Codec::Flac));
    assert_eq!(track(b"lpcm", &[]), Some(Codec::Other));
}

#[test]
fn sound_that_does_not_say_how_it_is_decoded_is_a_track_all_the_same() {
    for kind in [b"Opus", b"fLaC", b"mp4a"] {
        let track = sound(*kind, &entry(0, &[])).expect("a track");

        assert_eq!((track.kind, track.codec), (Kind::Sound, Codec::Other));
    }
}

#[test]
fn quicktime_says_the_rate_and_the_channels_of_later_films_elsewhere() {
    let mut boxes = Writer::default();
    boxes.zeros(8);
    boxes.u16(2);
    boxes.zeros(22);
    boxes.u64(48_000f64.to_bits());
    boxes.u32(6);
    boxes.zeros(20);
    boxes.bytes(&boxed(b"wave", &decoder(0x40)));

    let track = sound(*b"mp4a", &boxes.into_bytes()).expect("a track");

    assert_eq!((track.rate, track.channels), (48_000, 6));
    assert_eq!((track.codec, &track.config[..]), (Codec::Aac, &[0x11, 0x90][..]));
}

#[test]
fn sound_says_its_rate_and_its_channels() {
    let track = sound(*b"ac-3", &entry(0, &[])).expect("a track");

    assert_eq!((track.rate, track.channels), (48_000, 6));
}

#[test]
fn quicktime_keeps_what_aac_is_told_further_down() {
    let held = boxed(b"wave", &decoder(0x40));

    let track = sound(*b"mp4a", &entry(1, &held)).expect("a track");

    assert_eq!((track.codec, track.config), (Codec::Aac, vec![0x11, 0x90]));
}

#[test]
fn mp3_under_the_name_of_aac_is_another_sound() {
    let track = sound(*b"mp4a", &entry(0, &decoder(0x6B))).expect("a track");

    assert_eq!((track.codec, track.config), (Codec::Other, Vec::new()));
}

#[test]
fn pictures_are_known_by_the_name_of_their_entry() {
    let track = |kind: &[u8; 4]| picture(*kind, &[0; PICTURE_ENTRY]).map(|track| track.codec);

    for name in [b"avc1", b"avc3"] {
        assert_eq!(track(name), Some(Codec::H264));
    }
    for name in [b"hvc1", b"hev1", b"dvh1", b"dvhe"] {
        assert_eq!(track(name), Some(Codec::H265));
    }
    assert_eq!(track(b"av01"), Some(Codec::Av1));
    assert_eq!(track(b"vp09"), Some(Codec::Vp9));
    assert_eq!(track(b"mp4v"), Some(Codec::Other));
}

#[test]
fn an_empty_edit_holds_a_track_back_and_the_next_skips_its_start() {
    let edits = [(500, -1), (4000, 1024)];

    for version in [0, 1] {
        assert_eq!(
            opening(&edited(version, &edits), (1000, 48_000)),
            24_000 - 1024
        );
    }
}

#[test]
fn a_track_that_is_not_edited_begins_with_the_film() {
    assert_eq!(opening(&[], (1000, 48_000)), 0);
    assert_eq!(opening(&edited(0, &[]), (1000, 48_000)), 0);
    assert_eq!(opening(&edited(0, &[(500, -1)]), (1000, 48_000)), 0);
}

#[test]
fn a_header_says_the_language_and_the_clock_in_either_of_its_sizes() {
    let french = [0x1A, 0x41];
    let short = [&[0; 12][..], &[0, 0, 0, 25], &[0; 4], &french].concat();
    let wide = [&[1][..], &[0; 19], &[0, 0, 0, 25], &[0; 8], &french].concat();

    for header in [short, wide] {
        assert_eq!(scale(&header), Some(25));
        assert_eq!(language(&header), *b"fra");
    }
    assert_eq!(language(&[]), NO_LANGUAGE);
    assert_eq!(scale(&[0; 16]), None);
}

#[test]
fn a_list_shorter_than_it_says_ends_where_it_does() {
    let mut list = edited(0, &[(500, -1)]);
    list[23] = 2;

    assert_eq!(opening(&list, (1000, 48_000)), 0);
}
