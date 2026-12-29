use kroma_testing::{TempDir, temp_dir};

use super::*;
use crate::matroska::testing::{block, cluster, element, value};

const PICTURES: u8 = 1;
const SOUNDS: u8 = 2;
const SETS_THEN_KEY: [u8; 12] = [0, 0, 0, 2, 0x67, 0, 0, 0, 0, 2, 0x65, 0];
const KEY_ALONE: [u8; 6] = [0, 0, 0, 2, 0x65, 0];

fn track(number: u8, (kind, codec): (u64, &[u8]), config: &[u8]) -> Vec<u8> {
    let entry = [
        value(0xD7, number.into()),
        value(0x83, kind),
        element(0x86, &[codec]),
        element(0x63A2, &[config]),
    ];
    element(0xAE, &[&entry.concat()])
}

// A film of six seconds with a key picture every two, the first alone coming with
// the sets all are decoded by.
fn film(more: &[Vec<u8>]) -> (TempDir, Result<Arc<Film>, Unread>) {
    let picture = track(PICTURES, (1, b"V_MPEG4/ISO/AVC"), &[1, 0x64, 0, 0x28, 0xFF]);
    let tracks = element(0x1654_AE6B, &[&picture, &more.concat()]);
    let info = element(
        0x1549_A966,
        &[&element(0x4489, &[&6000.0_f64.to_be_bytes()])],
    );
    let clusters = [&SETS_THEN_KEY[..], &KEY_ALONE, &KEY_ALONE]
        .iter()
        .zip([0, 2000, 4000])
        .map(|(held, time)| cluster(time, &[block((PICTURES, 0), true, held)]))
        .collect::<Vec<_>>();
    let index = |begins: usize| {
        let mut place = begins;
        let points = clusters.iter().zip([0, 2000, 4000]).map(|(cluster, time)| {
            let named = [value(0xF7, PICTURES.into()), value(0xF1, place as u64)].concat();
            place += cluster.len();
            element(0xBB, &[&value(0xB3, time), &element(0xB7, &[&named])])
        });
        element(0x1C53_BB6B, &[&points.collect::<Vec<_>>().concat()])
    };
    let begins = info.len() + tracks.len() + index(0).len();
    let inside = [info, tracks, index(begins), clusters.concat()].concat();
    let dir = temp_dir("film");
    let at = dir.path().join("film.mkv");
    let bytes = [element(0x1A45_DFA3, &[]), element(0x1853_8067, &[&inside])].concat();
    std::fs::write(&at, bytes).expect("write it");
    let opened = Film::open(&at, &[(0, Wanted::Kept)]);
    (dir, opened)
}

#[test]
fn a_film_no_later_picture_of_which_stands_alone_is_taken_up_at_the_nearest() {
    let (_dir, film) = film(&[]);
    let film = film.expect("a film read here");

    let showing = film.from(5.0).expect("a showing of it");

    assert_eq!(showing.start(), 4.0);
    assert!(showing.leans_back(0).expect("read it"));
    assert!(film.sounds().is_empty());
}

#[test]
fn sound_that_is_not_there_when_the_film_begins_is_told_so() {
    let (_dir, refused) = film(&[track(SOUNDS, (2, b"A_AC3"), &[])]);

    let refused = refused.err().expect("a film not read here");

    assert_eq!(
        refused.to_string(),
        "sound that begins late in the film is not repackaged here"
    );
}
