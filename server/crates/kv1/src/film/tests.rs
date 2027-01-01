use kroma_testing::{TempDir, temp_dir};

use super::*;
use crate::matroska::testing::{block, cluster, element, value};

pub(super) const PICTURES: u8 = 1;
const HEADERS_LEFT_OUT: u64 = 3;
pub(super) const SOUNDS: u8 = 2;
pub(super) const SETS_THEN_KEY: [u8; 12] = [0, 0, 0, 2, 0x67, 0, 0, 0, 0, 2, 0x65, 0];
pub(super) const KEY_ALONE: [u8; 6] = [0, 0, 0, 2, 0x65, 0];

pub(super) fn track(number: u8, (kind, codec): (u64, &[u8]), config: &[u8]) -> Vec<u8> {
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
    film_of(&[&[picture], more].concat())
}

// The same film, whose file leaves `held` out at the start of every picture.
fn film_without(held: &[u8]) -> Arc<Film> {
    let told = [value(0x4254, HEADERS_LEFT_OUT), element(0x4255, &[held])].concat();
    let entry = [
        value(0xD7, PICTURES.into()),
        value(0x83, 1),
        element(0x86, &[b"V_MPEG4/ISO/AVC"]),
        element(0x63A2, &[&[1, 0x64, 0, 0x28, 0xFF]]),
        element(0x6D80, &[&element(0x6240, &[&element(0x5034, &[&told])])]),
    ];
    let (_dir, film) = film_of(&[element(0xAE, &[&entry.concat()])]);
    film.expect("a film read here")
}

fn film_of(tracks: &[Vec<u8>]) -> (TempDir, Result<Arc<Film>, Unread>) {
    let held = [&SETS_THEN_KEY[..], &KEY_ALONE, &KEY_ALONE];
    let clusters = held.iter().zip([0, 2000, 4000]);
    let clusters = clusters.map(|(held, time)| (time, vec![block((PICTURES, 0), true, held)]));
    film_cut(tracks, &clusters.collect::<Vec<_>>())
}

// A film of `tracks` with a key picture in each of its clusters, which hold the blocks
// said at the time said.
pub(super) fn film_cut(
    tracks: &[Vec<u8>],
    clusters: &[(u64, Vec<Vec<u8>>)],
) -> (TempDir, Result<Arc<Film>, Unread>) {
    let tracks = element(0x1654_AE6B, &[&tracks.concat()]);
    let info = element(
        0x1549_A966,
        &[&element(0x4489, &[&6000.0_f64.to_be_bytes()])],
    );
    let times = clusters.iter().map(|(time, _)| *time);
    let clusters = clusters.iter().map(|(time, blocks)| cluster(*time, blocks));
    let clusters = clusters.collect::<Vec<_>>();
    let index = |begins: usize| {
        let mut place = begins;
        let points = clusters.iter().zip(times.clone()).map(|(cluster, time)| {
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
fn a_film_tells_where_it_can_be_begun_and_how_long_it_is() {
    let (_dir, film) = film(&[]);
    let film = film.expect("a film read here");

    let beginnings: Vec<f64> = film.beginnings().collect();

    assert_eq!(beginnings, [0.0, 2.0, 4.0]);
    assert_eq!(film.seconds(), 6.0);
}

#[test]
fn a_film_is_listened_to_from_the_picture_before_the_one_there() {
    let (_dir, film) = film(&[]);
    let film = film.expect("a film read here");

    let read_from = [0.0, 1.9, 3.9, 4.0, 60.0].map(|from| film.picture_well_before(from));

    assert_eq!(read_from, [0, 0, 0, 1, 1]);
}

fn pieces_twice(film: &Film) -> Vec<(Vec<u8>, Vec<u8>)> {
    let spans = film.spans(0, 1);
    let pieces = spans.iter().map(|span| {
        let once = film.piece(*span).expect("read it");
        let again = film.piece(*span).expect("read it again");
        let all = once.all();
        (once.finished(film, 7), again.written(film, (7, &all)))
    });
    pieces.collect()
}

#[test]
fn a_piece_written_over_what_was_read_of_it_is_the_one_written_beside_it() {
    let (_dir, film) = film(&[]);

    let pieces = pieces_twice(&film.expect("a film read here"));

    assert_eq!(pieces.len(), 3);
    for (finished, written) in pieces {
        assert_eq!(finished, written);
    }
}

#[test]
fn what_the_file_leaves_out_is_put_back_in_a_piece_written_over_what_was_read() {
    let left_out = [0, 0, 0, 1, 0x0C];

    let pieces = pieces_twice(&film_without(&left_out));

    assert_eq!(pieces.len(), 3);
    for (finished, written) in pieces {
        assert_eq!(finished, written);
    }
}

#[test]
fn pictures_longer_than_the_file_has_them_are_written_beside_what_was_read() {
    let left_out = [&70_000_u32.to_be_bytes()[..], &[0x0C; 70_000]].concat();

    let pieces = pieces_twice(&film_without(&left_out));

    assert_eq!(pieces.len(), 3);
    for (finished, written) in pieces {
        assert!(finished.len() > 70_000);
        assert_eq!(finished, written);
    }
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
