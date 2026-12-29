use super::*;
use crate::bytes::read_u32;

fn entries(count: u64) -> Vec<Entry> {
    (0..count)
        .map(|index| Entry {
            time: index * 40,
            place: 900 + index,
            run: 2,
        })
        .collect()
}

#[test]
fn a_file_ends_with_how_long_its_index_is() {
    let index = end(&[entries(3), entries(1)]);

    let len = index.len();
    assert_eq!(read_u32(&index, 0), Some(len as u32));
    assert_eq!(&index[len - 12..len - 8], b"mfro");
    assert_eq!(read_u32(&index, len - 4), Some(len as u32));
}

#[test]
fn an_index_says_when_and_where_each_run_begins() {
    let index = end(&[entries(2)]);

    let track = &index[8..];
    let told = [16, 20, 24].map(|at| read_u32(track, at - 4).expect("a number"));
    assert_eq!((&track[4..8], told), (&b"tfra"[..], [1, 0, 2]));
    let second = &track[24 + 19..24 + 2 * 19];
    assert_eq!(second[..8], 40u64.to_be_bytes());
    assert_eq!(second[8..16], 901u64.to_be_bytes());
    assert_eq!(second[16..], [2, 1, 1]);
}

#[test]
fn an_index_with_a_track_in_every_part_is_as_long_as_one_can_be() {
    assert_eq!(end(&[entries(5), entries(5)]).len(), longest(2, 5));
    assert!(end(&[entries(5), entries(4)]).len() < longest(2, 5));
}

#[test]
fn nothing_takes_the_room_it_is_given() {
    let filled = filler(20).expect("room for it");

    assert_eq!((filled.len(), &filled[..8]), (20, &b"\0\0\0\x14free"[..]));
    assert_eq!(filler(0), Some(Vec::new()));
    assert_eq!(filler(7), None);
}
