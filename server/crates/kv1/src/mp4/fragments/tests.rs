use super::*;
use crate::fragment::Writer;
use crate::track::Codec;

const RECORD: &[u8] = &[1, 100, 0, 31, 0xFF];

/// A fragment as a program may write one: what its header tells, which of the values it
/// tells of every picture, those values, and what the pictures are in.
struct Told<'a> {
    header: (u32, &'a [u32]),
    every: u32,
    values: &'a [u32],
    count: u32,
    media: &'a [u8],
}

fn full(boxes: &mut Writer, (name, flags): (&[u8; 4], u32), values: &[u32]) {
    boxes.full((name, 0, flags), |boxes| {
        values.iter().for_each(|value| boxes.u32(*value))
    });
}

fn moov(boxes: &mut Writer) {
    let entry = |boxes: &mut Writer| {
        boxes.zeros(24);
        boxes.u16(640);
        boxes.u16(360);
        boxes.zeros(50);
        boxes.within(b"avcC", |boxes| boxes.bytes(RECORD));
    };
    let mdia = |boxes: &mut Writer| {
        boxes.full((b"hdlr", 0, 0), |boxes| boxes.bytes(b"\0\0\0\0vide"));
        boxes.within(b"minf", |boxes| {
            boxes.within(b"stbl", |boxes| {
                boxes.full((b"stsd", 0, 0), |boxes| {
                    boxes.u32(1);
                    boxes.within(b"avc1", entry);
                });
            });
        });
    };
    boxes.within(b"moov", |boxes| {
        boxes.within(b"trak", |boxes| boxes.within(b"mdia", mdia));
    });
}

fn moof(boxes: &mut Writer, told: &Told<'_>, place: u32) -> usize {
    let begins = boxes.len();
    let values: Vec<u32> = [told.count, place]
        .iter()
        .chain(told.values)
        .copied()
        .collect();
    boxes.within(b"moof", |boxes| {
        full(boxes, (b"mfhd", 0), &[1]);
        boxes.within(b"traf", |boxes| {
            full(boxes, (b"tfhd", told.header.0), told.header.1);
            full(boxes, (b"trun", TELLS_PLACE | told.every), &values);
        });
    });
    boxes.len() - begins
}

fn film(fragments: &[Told<'_>]) -> Vec<u8> {
    let mut boxes = Writer::default();
    moov(&mut boxes);
    for told in fragments {
        let len = moof(&mut Writer::default(), told, 0);
        moof(&mut boxes, told, len as u32 + 8);
        boxes.within(b"mdat", |boxes| boxes.bytes(told.media));
    }
    boxes.into_bytes()
}

/// A film cut in fragments, each of so many pictures.
pub(crate) fn in_fragments(fragments: &[&[&[u8]]]) -> Vec<u8> {
    let kept: Vec<(Vec<u32>, Vec<u8>)> = fragments
        .iter()
        .map(|pictures| {
            let sizes = pictures.iter().map(|picture| picture.len() as u32);
            (sizes.collect(), pictures.concat())
        })
        .collect();
    let told = kept.iter().map(|(sizes, media)| Told {
        header: (0, &[1]),
        every: EVERY_SIZE,
        values: sizes,
        count: sizes.len() as u32,
        media,
    });
    film(&told.collect::<Vec<_>>())
}

fn read(film: &[u8]) -> Option<Vec<&[u8]>> {
    let (_, places) = pictures(film)?;
    Some(places.into_iter().map(|place| &film[place]).collect())
}

#[test]
fn the_pictures_of_every_fragment_are_found() {
    let film = in_fragments(&[&[b"one", b"two!"], &[b"three"]]);

    let (track, _) = pictures(&film).expect("a film in fragments");

    assert_eq!((track.codec, &track.config[..]), (Codec::H264, RECORD));
    assert_eq!(read(&film).unwrap(), [&b"one"[..], b"two!", b"three"]);
}

#[test]
fn what_else_is_told_of_every_picture_is_passed_over() {
    let film = film(&[Told {
        header: (0, &[1]),
        every: TELLS_FIRST | EVERY_DURATION | EVERY_SIZE | EVERY_FLAGS | EVERY_SHIFT,
        values: &[9, 40, 3, 0, 80, 41, 4, 0, 80],
        count: 2,
        media: b"onetwo!",
    }]);

    assert_eq!(read(&film).unwrap(), [&b"one"[..], b"two!"]);
}

#[test]
fn a_size_all_of_them_have_is_read_from_the_header() {
    let told = |header| Told {
        header,
        every: 0,
        values: &[],
        count: 2,
        media: b"onetwo",
    };

    let alone = film(&[told((USUAL_SIZE, &[1, 3]))]);
    let after_others = film(&[told((USUAL_SIZE | 0x1 | 0x2 | 0x8, &[1, 0, 0, 1, 40, 3]))]);
    let untold = film(&[told((0, &[1]))]);

    assert_eq!(read(&alone).unwrap(), [b"one", b"two"]);
    assert_eq!(read(&after_others).unwrap(), [b"one", b"two"]);
    assert!(read(&untold).is_none());
}

#[test]
fn pictures_shown_in_another_order_are_refused() {
    let shown_after = |shifts: [u32; 2]| {
        let values = &[3, shifts[0], 4, shifts[1]];
        let told = Told {
            header: (0, &[1]),
            every: EVERY_SIZE | EVERY_SHIFT,
            values,
            count: 2,
            media: b"onetwo!",
        };
        read(&film(&[told])).is_some()
    };

    assert!(shown_after([80, 80]));
    assert!(!shown_after([80, 40]));
}

#[test]
fn a_film_cut_short_is_refused() {
    let film = in_fragments(&[&[b"one", b"two!"]]);

    assert!(read(&film[..film.len() - 1]).is_none());
    assert!(read(&film[..40]).is_none());
}
