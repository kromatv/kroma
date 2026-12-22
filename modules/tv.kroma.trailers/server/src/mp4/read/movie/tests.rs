use super::*;

use crate::mp4::body::full_box;
use crate::mp4::fixture::words;

fn shortest<T>(body: &[u8], read: impl Fn(&Child<'_>) -> Result<T>) -> Option<usize> {
    (0..=body.len()).find(|length| {
        let child = Child {
            kind: *b"test",
            body: &body[..*length],
            whole: body,
        };
        read(&child).is_ok()
    })
}

#[test]
fn a_header_is_refused_until_its_last_field_is_whole() {
    let (short, long) = ([0; 200], [&[1][..], &[0; 199]].concat());

    let lengths = [&short[..], &long[..]].map(|body| {
        [
            shortest(body, read_mvhd),
            shortest(body, read_tkhd),
            shortest(body, read_mdhd),
        ]
    });

    assert_eq!(lengths[0], [Some(16), Some(84), Some(22)]);
    assert_eq!(lengths[1], [Some(24), Some(96), Some(34)]);
}

#[test]
fn a_long_header_is_read_past_its_wider_times() {
    let mvhd = words(b"mvhd", (1, 0), &[0, 0, 0, 0, 600]);
    let tkhd = words(
        b"tkhd",
        (1, 0),
        &[&[0, 0, 0, 0, 7][..], &[0; 16], &[640, 360]].concat(),
    );
    let mdhd = words(b"mdhd", (1, 0), &[0, 0, 0, 0, 90_000, 0, 0, 0x55c4_0000]);
    let only = |bytes: &[u8]| Child {
        kind: *b"test",
        body: Vec::leak(bytes[8..].to_vec()),
        whole: &[],
    };

    let read = (
        read_mvhd(&only(&mvhd)).unwrap(),
        read_tkhd(&only(&tkhd)).unwrap(),
        read_mdhd(&only(&mdhd)).unwrap(),
    );

    assert_eq!(read, (600, (7, 640, 360), (90_000, 0x55c4)));
}

#[test]
fn an_edit_list_is_read_entry_by_entry_and_stops_at_sixty_four() {
    let short = words(b"elst", (0, 0), &[1, 5, u32::MAX, 1]);
    let long = words(b"elst", (1, 0), &[1, 0, 5, u32::MAX, u32::MAX, 1]);
    let endless = full_box(b"elst", (0, 0), &[&[0xff; 4][..], &[0; 64 * 12]].concat());
    let edits = |bytes: &[u8]| {
        let child = Child {
            kind: *b"elst",
            body: &bytes[8..],
            whole: bytes,
        };
        read_elst(&child).map(|edits| {
            edits
                .iter()
                .map(|e| (e.segment_duration, e.media_time, e.rate))
                .collect::<Vec<_>>()
        })
    };

    assert_eq!(edits(&short).unwrap(), vec![(5, -1, 1)]);
    assert_eq!(edits(&long).unwrap(), vec![(5, -1, 1)]);
    assert_eq!(edits(&endless).unwrap().len(), 64);
    assert!(edits(&endless[..endless.len() - 1]).is_err());
}
