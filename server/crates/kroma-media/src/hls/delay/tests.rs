use super::super::boxes::{read_time, read_u32, top};
use super::super::retime::testing::{AUDIO, VIDEO, decode_times, segment};
use super::testing::{LATE_SOUND_EDITS, MOVIE_TIMESCALE, dubbed, edits, movie, trak};
use super::*;

fn edit_entries(init: &[u8], track: u32) -> Vec<(u64, u64)> {
    let moov = top(init, b"moov").expect("a movie");
    let trak = traks(init, &moov)
        .find(|trak| track_timescale(init, trak).is_some_and(|(id, _)| id == track))
        .expect("the track");
    let (_, elst) = edit_list(init, &trak).expect("an edit list");
    let version = elst.version(init);
    let width = if version == 1 { 8 } else { 4 };
    let count = read_u32(init, elst.body + 4).expect("a count");
    (0..usize::try_from(count).expect("a few edits"))
        .map(|n| elst.body + 8 + n * (2 * width + RATE_BYTES))
        .map(|at| {
            let held = read_time(init, at, version).expect("a duration");
            (
                held,
                read_time(init, at + width, version).expect("a media time"),
            )
        })
        .collect()
}

const LATE_SOUND: u64 = 47_424;

#[test]
fn a_track_that_starts_after_the_others_is_delayed_by_the_difference_in_its_own_ticks() {
    let init = dubbed();

    let delays = Delays::read(&init);

    assert_eq!((delays.on(VIDEO.0), delays.on(AUDIO.0)), (0, LATE_SOUND));
}

#[test]
fn the_offset_every_track_opens_on_delays_none_of_them() {
    let init = movie(&[
        trak((1, 15_360), edits(0, &[(133, -1), (0, 2048)])),
        trak((2, 44_100), edits(0, &[(110, -1), (0, 0)])),
    ]);

    let delays = Delays::read(&init);

    assert_eq!((delays.on(1), delays.on(2)), (353, 0));
}

#[test]
fn a_track_with_no_edit_list_is_the_one_the_others_are_late_against() {
    let init = movie(&[
        trak(VIDEO, Vec::new()),
        trak(AUDIO, edits(0, &LATE_SOUND_EDITS)),
    ]);

    let delays = Delays::read(&init);

    assert_eq!((delays.on(VIDEO.0), delays.on(AUDIO.0)), (0, 51_408));
}

#[test]
fn a_track_late_by_a_single_tick_is_delayed_by_it() {
    let init = movie(&[
        trak(VIDEO, Vec::new()),
        trak((2, MOVIE_TIMESCALE), edits(0, &[(1, -1), (0, 0)])),
    ]);

    assert_eq!(Delays::read(&init).on(2), 1);
}

#[test]
fn a_track_alone_loses_its_empty_edit_too() {
    let init = movie(&[trak(AUDIO, edits(0, &LATE_SOUND_EDITS))]);

    assert_eq!(edit_entries(&undelayed(init), AUDIO.0), [(0, 0)]);
}

#[test]
fn a_movie_that_does_not_say_how_long_its_ticks_are_delays_nothing() {
    let mut init = dubbed();
    let at = init
        .windows(4)
        .position(|bytes| bytes == MOVIE_TIMESCALE.to_be_bytes())
        .expect("the movie's timescale");
    init[at..at + 4].fill(0);

    assert_eq!(Delays::read(&init), Delays::default());
    assert_eq!(undelayed(init.clone()), init);
}

#[test]
fn a_track_whose_edit_list_opens_on_media_is_not_delayed() {
    let init = movie(&[trak(VIDEO, edits(0, &[(0, 1328)])), trak(AUDIO, Vec::new())]);

    let delays = Delays::read(&init);

    assert_eq!(delays, Delays::default());
}

#[test]
fn a_lone_empty_edit_holds_no_media_and_delays_nothing() {
    let init = movie(&[
        trak(VIDEO, Vec::new()),
        trak(AUDIO, edits(0, &[(1071, -1)])),
    ]);

    let delays = Delays::read(&init);

    assert_eq!(delays, Delays::default());
}

#[test]
fn the_init_keeps_only_the_edits_that_hold_media() {
    let init = dubbed();

    let served = undelayed(init.clone());

    assert_eq!(edit_entries(&served, VIDEO.0), vec![(0, 1328)]);
    assert_eq!(edit_entries(&served, AUDIO.0), vec![(0, 0)]);
    assert_eq!(served.len(), init.len() - 24);
    assert_eq!(
        top(&served, b"moov").map(|moov| moov.inner().end),
        Some(served.len())
    );
}

#[test]
fn a_64_bit_edit_list_loses_its_empty_edit_like_a_32_bit_one() {
    let init = movie(&[
        trak(VIDEO, Vec::new()),
        trak(AUDIO, edits(1, &LATE_SOUND_EDITS)),
    ]);

    let served = undelayed(init.clone());

    assert_eq!(Delays::read(&init).on(AUDIO.0), 51_408);
    assert_eq!(edit_entries(&served, AUDIO.0), vec![(0, 0)]);
    assert_eq!(served.len(), init.len() - 20);
}

#[test]
fn an_init_with_no_empty_edit_is_served_as_it_came() {
    let init = movie(&[trak(VIDEO, edits(0, &[(0, 1328)]))]);

    let served = undelayed(init.clone());

    assert_eq!(served, init);
}

#[test]
fn bytes_that_are_no_movie_are_served_as_they_came() {
    let served = undelayed(b"init".to_vec());

    assert_eq!(served, b"init");
}

#[test]
fn every_fragment_starts_a_delayed_track_that_much_later() {
    let delays = Delays::read(&dubbed());
    let later = segment(&[(VIDEO, 160_000), (AUDIO, 480_000)]);

    let served = delayed(later, &delays);

    assert_eq!(
        decode_times(&served),
        vec![(1, 160_000), (2, 480_000 + LATE_SOUND)]
    );
}

#[test]
fn a_segment_of_a_stream_with_no_delay_is_served_as_it_came() {
    let opening = segment(&[(VIDEO, 0), (AUDIO, 0)]);

    let served = delayed(opening.clone(), &Delays::default());

    assert_eq!(served, opening);
}
