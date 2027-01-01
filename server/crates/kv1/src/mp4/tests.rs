use std::io::Write;

use kroma_testing::temp_dir;

use super::*;
use crate::fragment::Writer;
use crate::track::Codec;

const MOVIE: u32 = 1000;
const PICTURE_SCALE: u32 = 100;
const SOUND_SCALE: u32 = 48_000;

fn table(boxes: &mut Writer, name: &[u8; 4], values: &[u32]) {
    boxes.full((name, 0, 0), |boxes| {
        values.iter().for_each(|value| boxes.u32(*value))
    });
}

struct Made<'a> {
    handler: &'a [u8; 4],
    scale: u32,
    edits: &'a [u32],
    entry: Vec<u8>,
    tables: &'a [(&'a [u8; 4], Vec<u32>)],
}

fn trak(boxes: &mut Writer, made: &Made<'_>) {
    boxes.within(b"trak", |boxes| {
        boxes.within(b"edts", |boxes| table(boxes, b"elst", made.edits));
        boxes.within(b"mdia", |boxes| {
            table(boxes, b"mdhd", &[0, 0, made.scale, 0]);
            boxes.full((b"hdlr", 0, 0), |boxes| {
                boxes.zeros(4);
                boxes.bytes(made.handler);
            });
            boxes.within(b"minf", |boxes| {
                boxes.within(b"stbl", |boxes| {
                    boxes.full((b"stsd", 0, 0), |boxes| {
                        boxes.u32(1);
                        boxes.bytes(&made.entry);
                    });
                    made.tables
                        .iter()
                        .for_each(|(name, values)| table(boxes, name, values));
                });
            });
        });
    });
}

fn picture_entry() -> Vec<u8> {
    let mut boxes = Writer::default();
    boxes.within(b"avc1", |boxes| {
        boxes.zeros(24);
        boxes.u16(640);
        boxes.u16(360);
        boxes.zeros(50);
        boxes.within(b"avcC", |boxes| boxes.bytes(b"record"));
        boxes.within(b"pasp", |boxes| boxes.bytes(&[0, 0, 0, 4, 0, 0, 0, 3]));
    });
    boxes.into_bytes()
}

fn sound_entry(object: u8) -> Vec<u8> {
    let mut boxes = Writer::default();
    boxes.within(b"mp4a", |boxes| {
        boxes.zeros(16);
        boxes.u16(2);
        boxes.zeros(6);
        boxes.u32(SOUND_SCALE << 16);
        boxes.full((b"esds", 0, 0), |boxes| {
            boxes.bytes(&[3, 0x80, 0x80, 0x80, 25, 0, 2, 0, 4, 17, object]);
            boxes.zeros(12);
            boxes.bytes(&[5, 2, 0x11, 0x90, 6, 1, 2]);
        });
    });
    boxes.into_bytes()
}

// Four pictures of 40 ms, shown in another order than they are in the file and
// from 80 ms on, two of them keys. The sound is in one piece between them.
fn moov(object: u8, media: u32) -> Vec<u8> {
    let mut boxes = Writer::default();
    let pictures = Made {
        handler: b"vide",
        scale: PICTURE_SCALE,
        edits: &[2, 80, u32::MAX, 0x1_0000, 160, 4, 0x1_0000],
        entry: picture_entry(),
        tables: &[
            (b"stts", vec![1, 4, 4]),
            (b"ctts", vec![3, 1, 4, 2, 8, 1, 0]),
            (b"stss", vec![2, 1, 4]),
            (b"stsz", vec![0, 4, 2, 2, 2, 2]),
            (b"stsc", vec![1, 1, 2, 1]),
            (b"stco", vec![2, media, media + 10]),
        ],
    };
    let sounds = Made {
        handler: b"soun",
        scale: SOUND_SCALE,
        edits: &[1, 160, 0, 0x1_0000],
        entry: sound_entry(object),
        tables: &[
            (b"stts", vec![1, 3, 1024]),
            (b"stsz", vec![2, 3]),
            (b"stsc", vec![1, 1, 3, 1]),
            (b"co64", vec![1, 0, media + 4]),
        ],
    };
    boxes.within(b"moov", |boxes| {
        table(boxes, b"mvhd", &[0, 0, MOVIE, 0]);
        trak(boxes, &pictures);
        trak(boxes, &sounds);
    });
    boxes.into_bytes()
}

fn film(object: u8) -> Mp4 {
    let mut head = b"\0\0\0\x10ftypisom\0\0\0\0".to_vec();
    let media = head.len() as u32 + 8;
    head.extend(b"\0\0\0\x16mdatp0p1s0s1s2p2p3");
    head.extend(moov(object, media));
    Mp4::open(&file(&head))
        .expect("read it")
        .expect("an MP4 file")
}

const AAC: u8 = 0x40;

fn file(bytes: &[u8]) -> File {
    let dir = temp_dir("mp4");
    let at = dir.path().join("film.mp4");
    let mut file = File::create(&at).expect("a file");
    file.write_all(bytes).expect("write it");
    File::open(at).expect("open it")
}

fn read_all(film: &Mp4, span: Span) -> Vec<(i64, String)> {
    let [picture, sound] = film.tracks() else {
        panic!("two tracks")
    };
    let mut buf = Vec::new();
    let chosen = Chosen {
        picture,
        sounds: vec![sound],
    };
    let samples = film.read(&chosen, span, &mut buf).expect("read a span");
    let named = |sample: &Sample| String::from_utf8_lossy(&buf[sample.range()]).into_owned();
    samples
        .iter()
        .map(|sample| (sample.time, named(sample)))
        .collect()
}

fn named(samples: &[(i64, &str)]) -> Vec<(i64, String)> {
    samples
        .iter()
        .map(|(time, name)| (*time, (*name).to_owned()))
        .collect()
}

#[test]
fn every_sample_is_where_the_tables_say_and_shown_when_the_edits_say() {
    let whole = read_all(
        &film(AAC),
        Span {
            from: None,
            until: None,
        },
    );

    let pictures = [(8, "p0"), (16, "p1"), (20, "p2"), (16, "p3")];
    let sounds = [(0, "s0"), (1024, "s1"), (2048, "s2")];
    assert_eq!(whole, named(&[&pictures[..], &sounds[..]].concat()));
}

#[test]
fn a_span_takes_the_sound_that_begins_within_it() {
    let film = film(AAC);
    let [_, last] = *film.keys() else {
        panic!("two keys")
    };

    let before = read_all(
        &film,
        Span {
            from: None,
            until: Some(last),
        },
    );
    let after = read_all(
        &film,
        Span {
            from: Some(last),
            until: None,
        },
    );

    assert_eq!(before.len() + after.len(), 7);
    assert_eq!(after, named(&[(16, "p3")]));
}

#[test]
fn the_boxes_that_say_more_of_the_picture_go_on_with_it() {
    let film = film(AAC);

    let picture = &film.tracks()[0];

    assert_eq!(
        (picture.size, &picture.config[..]),
        ((640, 360), &b"record"[..])
    );
    assert_eq!(picture.described, b"\0\0\0\x10pasp\0\0\0\x04\0\0\0\x03");
}

#[test]
fn aac_says_how_it_is_decoded_and_mp3_under_its_name_is_not_taken_for_it() {
    const MP3: u8 = 0x6B;

    let (aac, mp3) = (film(AAC), film(MP3));
    let (aac, mp3) = (&aac.tracks()[1], &mp3.tracks()[1]);

    assert_eq!(
        (aac.codec, &aac.config[..]),
        (Codec::Aac, &[0x11, 0x90][..])
    );
    assert_eq!(mp3.codec, Codec::Other);
}

#[test]
fn the_first_of_all_the_tracks_is_when_the_film_begins() {
    let film = film(AAC);
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: Vec::new(),
    };

    let opening = film
        .opening(&chosen, (1, &mut Vec::new()))
        .expect("the opening");

    assert_eq!((opening.begins, opening.samples.len()), (0, 4));
}

#[test]
fn as_many_samples_of_the_sound_are_read_as_are_asked_for() {
    let film = film(AAC);
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: vec![&film.tracks()[1]],
    };

    let read = [1, 2].map(|least| {
        let opening = film.opening(&chosen, (least, &mut Vec::new()));
        let samples = opening.expect("the opening").samples;
        samples.iter().filter(|sample| sample.of == 1).count()
    });

    assert_eq!(read, [1, 2]);
}

#[test]
fn a_film_already_cut_in_fragments_is_not_opened() {
    let mut boxes = Writer::default();
    boxes.within(b"moov", |boxes| {
        table(boxes, b"mvhd", &[0, 0, MOVIE, 0]);
        boxes.within(b"mvex", |_| ());
    });

    let opened = Mp4::open(&file(&boxes.into_bytes())).expect("read it");

    assert!(opened.is_none());
}

#[test]
fn a_file_of_another_kind_is_not_opened() {
    assert!(
        Mp4::open(&file(b"RIFF\0\0\0\0AVI LIST"))
            .expect("read it")
            .is_none()
    );
    assert!(Mp4::open(&file(b"")).expect("read it").is_none());
}

#[test]
fn a_film_is_found_behind_a_box_with_a_long_length() {
    let long = [&b"\0\0\0\x01free\0\0\0\0\0\0\0\x14"[..], &[0; 4]].concat();
    let moov = moov(AAC, 0);

    let opened = Mp4::open(&file(&[long, moov].concat())).expect("read it");

    assert!(opened.is_some());
}

#[test]
fn a_box_that_ends_after_its_file_is_told_so() {
    let mut cut = moov(AAC, 0);
    cut.truncate(100);

    let refused = Mp4::open(&file(&cut)).err().expect("a file cut short");

    assert_eq!(refused.to_string(), "a box that ends after its file");
}

#[test]
fn a_box_shorter_than_its_own_head_ends_the_search() {
    let opened = Mp4::open(&file(b"\0\0\0\x08free\0\0\0\x02moov")).expect("read it");

    assert!(opened.is_none());
}

#[test]
fn samples_outside_of_the_file_are_told_so() {
    let film = Mp4::open(&file(&moov(AAC, 1 << 30)))
        .expect("read it")
        .expect("an MP4 file");
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: Vec::new(),
    };

    let refused = film.read(
        &chosen,
        Span {
            from: None,
            until: None,
        },
        &mut Vec::new(),
    );

    assert_eq!(
        refused.expect_err("no samples").to_string(),
        "samples outside of the file"
    );
}

#[test]
fn a_film_that_names_no_key_can_be_taken_up_at_any_picture() {
    let mut moov = moov(AAC, 0);
    let named = moov.windows(4).position(|name| name == b"stss");
    let named = named.expect("the table of keys");
    moov[named..named + 4].copy_from_slice(b"free");

    let film = Mp4::open(&file(&moov)).expect("read it").expect("a film");

    assert_eq!(film.keys().len(), 4);
}

#[test]
fn a_file_of_nothing_but_small_boxes_is_not_gone_through_for_ever() {
    let boxes = b"\0\0\0\x08free".repeat(MOST_BOXES + 1);
    let film = [boxes, moov(AAC, 0)].concat();

    let opened = Mp4::open(&file(&film)).expect("read it");

    assert!(opened.is_none());
}

#[test]
fn a_track_the_film_does_not_have_has_no_samples() {
    let film = film(AAC);
    let other = Track {
        number: 9,
        ..film.tracks()[1].clone()
    };

    assert!(film.wanted((1, &other), 0..3).is_empty());
    assert_eq!(film.heard(&other, 0..9000), 0..0);
}

#[test]
fn the_sound_given_with_a_picture_is_the_first_heard_from_then_on() {
    let film = film(AAC);
    let [picture, sound] = film.tracks() else {
        panic!("two tracks")
    };
    let chosen = Chosen {
        picture,
        sounds: vec![sound],
    };

    let heard = [0, 1, 4, 5].map(|time| film.heard_from(Key { time, place: 0 }, &chosen));

    assert_eq!(heard.concat(), [Some(0), Some(1024), Some(2048), None]);
}
