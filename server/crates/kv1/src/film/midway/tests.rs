use std::sync::Arc;

use super::super::tests::{KEY_ALONE, PICTURES, SETS_THEN_KEY, SOUNDS, film_cut, track};
use super::*;
use crate::bytes::read_u64;
use crate::matroska::testing::block;

// What reorders its pictures has each wait for one more.
const WAIT: i64 = 40;

fn picture(after: i16) -> Vec<u8> {
    block((PICTURES, after), false, &KEY_ALONE)
}

fn key(after: i16) -> Vec<u8> {
    block((PICTURES, after), true, &SETS_THEN_KEY)
}

fn sound(after: i16) -> Vec<u8> {
    block((SOUNDS, after), true, &[7; 8])
}

// A key with enough pictures after it, one in two shown before the one sent ahead of it.
fn many_pictures(from: i16) -> Vec<Vec<u8>> {
    let pairs = (0..12).flat_map(|pair| [80, 40].map(|after| from + pair * 80 + after));
    std::iter::once(key(from))
        .chain(pairs.map(picture))
        .collect()
}

fn opened(clusters: &[(u64, Vec<Vec<u8>>)]) -> Arc<Film> {
    let tracks = [
        track(PICTURES, (1, b"V_MPEG4/ISO/AVC"), &[1, 0x64, 0, 0x28, 0xFF]),
        track(SOUNDS, (2, b"A_AAC"), &[0x11, 0x90]),
    ];
    let (_dir, film) = film_cut(&tracks, clusters);
    let film = film.expect("a film read here");
    assert_eq!(film.wait(), WAIT);
    film
}

// One whose clock says 500 when it begins, taken up at a key with `more` after it.
fn begun_late(more: &[Vec<u8>]) -> Arc<Film> {
    opened(&[
        (500, [vec![sound(0)], many_pictures(0)].concat()),
        (2500, [&[key(0)], more].concat()),
    ])
}

fn clocks(piece: &[u8]) -> Vec<u64> {
    let times = piece.windows(4).enumerate();
    let times = times.filter(|(_, name)| name == b"tfdt");
    times
        .filter_map(|(at, _)| read_u64(piece, at + 8))
        .collect()
}

#[test]
fn a_film_is_taken_up_at_the_key_that_is_shown_at_the_very_second() {
    let film = begun_late(&[sound(0)]);

    let begun = [1.999, 2.0].map(|secs| film.from(secs).expect("a showing").start());

    assert_eq!(begun, [0.0, 2.0]);
}

#[test]
fn its_clock_begins_when_its_first_picture_is_decoded() {
    let film = begun_late(&[picture(-120), sound(0), picture(40)]);

    let showing = film.from(3.0).expect("a showing");

    let piece = showing.piece(0).expect("read it").expect("a piece");
    assert_eq!((showing.start(), showing.clock()), (2.0, 1.84));
    assert_eq!(clocks(&piece)[0], 0);
}

#[test]
fn its_clock_begins_with_its_sound_where_that_is_heard_sooner() {
    const SOONER: i16 = 208;
    let film = begun_late(&[sound(-SOONER), picture(40)]);

    let showing = film.from(3.0).expect("a showing");

    let piece = showing.piece(0).expect("read it").expect("a piece");
    assert_eq!(showing.clock(), 1.792);
    assert_eq!(clocks(&piece), [(i64::from(SOONER) - WAIT) as u64, 0]);
}

#[test]
fn a_film_taken_up_near_its_beginning_is_given_from_there() {
    let film = opened(&[
        (0, vec![sound(0), key(0), sound(21)]),
        (400, [many_pictures(0), vec![sound(0)]].concat()),
    ]);

    let begun = [0.5, 0.6].map(|secs| {
        let showing = film.from(secs).expect("a showing");
        (showing.start(), showing.clock())
    });

    assert_eq!(begun, [(0.0, 0.0), (0.4, 0.36)]);
}

#[test]
fn a_film_that_shows_its_first_picture_late_still_counts_from_its_beginning() {
    let sounds = [-300, -172, -44].map(sound).to_vec();
    let film = opened(&[(300, [sounds, many_pictures(0)].concat())]);

    let showing = film.from(9.0).expect("a showing");

    assert_eq!((showing.start(), showing.clock()), (0.0, 0.0));
}

#[test]
fn no_clock_begins_before_the_film() {
    let film = opened(&[
        (0, vec![key(0), sound(0)]),
        (20, [many_pictures(0), vec![sound(0)]].concat()),
    ]);

    let showing = film.from(1.0).expect("a showing");

    assert_eq!((showing.start(), showing.clock()), (0.02, 0.0));
}
