use super::*;
use crate::track::testing::track;
use crate::track::{Codec, PICTURE, Sample};

const STEP: u32 = 1024;

fn heard(from: u64, count: usize) -> Heard {
    Heard {
        from,
        step: STEP,
        places: (0..count).map(|index| index..index + 1).collect(),
        made: None,
    }
}

fn sounding(heard: Heard, made: Option<Vec<u8>>) -> Piece {
    let mut piece = Piece::new(vec![1; 4], &[], (None, 0));
    piece.sounds = vec![Heard { made, ..heard }];
    piece
}

fn left(heard: &Heard) -> (u64, Option<usize>, Option<usize>) {
    let place = |place: Option<&Range<usize>>| place.map(|place| place.start);
    (
        heard.from,
        place(heard.places.first()),
        place(heard.places.last()),
    )
}

#[test]
fn sound_is_heard_on_the_nearest_multiple_of_what_a_sample_of_it_lasts() {
    let mut early = heard(10_340, 4);
    let mut late = heard(10_800, 4);

    early.hear_sooner(10_240, 0..100_000);
    late.hear_sooner(10_240, 0..100_000);

    assert_eq!([early.from, late.from], [0, 1024]);
    assert_eq!([early.places.len(), late.places.len()], [4, 4]);
}

#[test]
fn what_is_not_heard_within_the_passage_is_left_out() {
    let mut both_ends = heard(50 * 1024, 10);

    both_ends.hear_sooner(48 * 1024, 3 * 1024 + 1..9 * 1024);

    assert_eq!(left(&both_ends), (4 * 1024, Some(2), Some(6)));
}

#[test]
fn sound_that_is_all_heard_before_the_passage_or_after_it_is_left_out() {
    for within in [0..1024, 40 * 1024..50 * 1024] {
        let mut elsewhere = heard(20 * 1024, 4);

        elsewhere.hear_sooner(0, within);

        assert!(elsewhere.places.is_empty());
    }
}

#[test]
fn what_is_missing_at_either_end_is_silent() {
    let mut piece = sounding(heard(4 * 1024, 4), None);

    piece.fill(0, (&[0, 0], (Some(2 * 1024 - 5), Some(9 * 1024))));

    let silent = 4..6;
    let expected = [
        &silent,
        &silent,
        &(0..1),
        &(1..2),
        &(2..3),
        &(3..4),
        &silent,
    ];
    let filled = &piece.sounds[0];
    assert_eq!(filled.from, 2 * 1024);
    assert!(filled.places.iter().eq(expected), "{:?}", filled.places);
    assert_eq!(piece.read, [1, 1, 1, 1, 0, 0]);
}

#[test]
fn silence_is_put_after_what_the_sound_was_made_into() {
    let mut piece = sounding(heard(4 * 1024, 4), Some(vec![2; 4]));

    piece.fill(0, (&[0], (None, Some(9 * 1024))));

    assert_eq!(piece.sounds[0].places.last(), Some(&(4..5)));
    assert_eq!(piece.sounds[0].made, Some(vec![2, 2, 2, 2, 0]));
    assert_eq!(piece.read, [1; 4]);
}

#[test]
fn sound_that_goes_on_past_both_ends_needs_no_silence() {
    let mut piece = sounding(heard(4 * 1024, 4), None);

    piece.fill(0, (&[0, 0], (Some(5 * 1024), Some(6 * 1024))));
    piece.fill(0, (&[0, 0], (None, None)));

    assert_eq!(left(&piece.sounds[0]), (4 * 1024, Some(0), Some(3)));
}

#[test]
fn a_piece_without_sound_is_left_as_it_is() {
    let mut without = sounding(heard(0, 0), None);

    without.fill(0, (&[0], (Some(0), Some(9 * 1024))));
    without.fill(1, (&[0], (Some(0), Some(9 * 1024))));

    assert_eq!(
        (without.sounds[0].from, without.sounds[0].places.len()),
        (0, 0)
    );
    assert_eq!(without.read, [1; 4]);
}

#[test]
fn a_piece_whose_first_picture_was_not_read_is_left_as_it_is() {
    let cut_short = Sample {
        of: PICTURE,
        time: 0,
        is_key: true,
        at: 2,
        len: 9,
    };
    for pictures in [&[][..], &[cut_short]] {
        let mut piece = Piece::new(vec![1; 4], pictures, (None, 0));

        piece.begin_anew(&track(Codec::H264));

        assert_eq!(piece.read, [1; 4]);
        assert_eq!(piece.pictures.len(), pictures.len());
    }
}

#[test]
fn a_piece_can_end_where_no_picture_given_by_then_is_shown_later() {
    let picture = |time| Sample {
        of: PICTURE,
        time,
        is_key: time == 0,
        at: 0,
        len: 1,
    };
    let as_decoded = [0, 40, 160, 80, 120, 200].map(picture);
    let mut piece = Piece::new(vec![1], &as_decoded, (Some(240), 80));

    let ends: Vec<i64> = piece.ends().collect();

    piece.end_by(ends[2]);
    let kept: Vec<i64> = piece.pictures.iter().map(|picture| picture.time).collect();
    assert_eq!(ends, [40, 80, 200, 240]);
    assert_eq!(kept, [0, 40, 160, 80, 120]);
}
