use super::*;

use crate::mp4::fixture::track;

const RATE: u32 = 0x0001_0000;

fn edited(start: u64, edits: &[(u64, i64)]) -> Track {
    let mut track = track(500, &[(0, 1, 1000)]);
    track.movie_timescale = 100;
    track.start = start;
    track.edits = edits
        .iter()
        .map(|(segment_duration, media_time)| Edit {
            segment_duration: *segment_duration,
            media_time: *media_time,
            rate: RATE,
        })
        .collect();
    track
}

fn short_list(fields: &[u32]) -> Option<Vec<u8>> {
    let elst = crate::mp4::fixture::words(b"elst", (0, 0), fields);
    Some(boxed(b"edts", &[&elst]))
}

#[test]
fn a_track_starting_at_zero_needs_no_edit() {
    let written = edts(&edited(0, &[]));

    assert_eq!(written, None);
}

#[test]
fn a_track_starting_late_is_held_back_by_an_empty_edit() {
    let written = edts(&edited(250, &[]));

    assert_eq!(
        written,
        short_list(&[2, 500, u32::MAX, RATE, 2000, 0, RATE])
    );
}

#[test]
fn an_edit_is_moved_to_the_first_sample_of_the_file() {
    let written = edts(&edited(100, &[(300, 350), (300, 40)]));
    let unmoved = edts(&edited(0, &[(300, 0)]));

    assert_eq!(written, short_list(&[2, 3000, 250, RATE, 3000, 0, RATE]));
    assert_eq!(unmoved, short_list(&[1, 3000, 0, RATE]));
}

#[test]
fn an_empty_edit_stays_empty() {
    let written = edts(&edited(100, &[(300, -7)]));

    assert_eq!(written, short_list(&[1, 3000, u32::MAX, RATE]));
}

#[test]
fn an_edit_with_no_length_plays_what_is_left_of_the_track() {
    let written = edts(&edited(0, &[(0, 250), (0, 1500), (0, -1)]));

    assert_eq!(
        written,
        short_list(&[3, 1500, 250, RATE, 0, 1500, RATE, 2000, u32::MAX, RATE])
    );
}

#[test]
fn an_edit_past_thirty_two_bits_makes_the_whole_list_long() {
    let mut track = edited(0, &[]);
    track.movie_timescale = 1000;
    let longest_short = u64::from(u32::MAX);
    let last_short_time = i64::from(i32::MAX);

    let versions = [
        (longest_short, 0),
        (longest_short + 1, 0),
        (1, last_short_time),
        (1, last_short_time + 1),
    ]
    .map(|edit| {
        track.edits = edited(0, &[edit]).edits;
        edts(&track).unwrap()[16]
    });

    assert_eq!(versions, [0, 1, 0, 1]);
}

#[test]
fn a_long_edit_list_keeps_an_empty_edit_empty() {
    let written = edts(&edited(0, &[(1 << 40, -1)])).unwrap();

    let entry = [
        &((1u64 << 40) * 10).to_be_bytes()[..],
        &[0xff; 8],
        &RATE.to_be_bytes(),
    ]
    .concat();
    assert_eq!(written[24..], entry);
}
