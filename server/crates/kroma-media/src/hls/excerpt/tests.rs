use super::super::leading::testing::{
    Picture, SOUND_TICKS, ends_where_its_boxes_end, fragment, key, picture, picture_bytes, shown,
};
use super::super::retime::testing::{decode_times, segment_at};
use super::*;

const SCENE: [Picture; 4] = [
    key(500, 0),
    picture(500, 0),
    picture(400, 0),
    picture(600, 0),
];

#[test]
fn an_excerpt_goes_on_from_the_clock_of_the_first_picture_in_it() {
    let scene = fragment(1, &SCENE);

    let end = excerpt(&scene, |moment| moment.track == 1 && moment.at >= 1000).expect("an end");

    let pictures: Vec<_> = shown(&end).into_iter().map(|shown| shown.payload).collect();
    assert_eq!(pictures, [picture_bytes(2), picture_bytes(3)]);
    assert_eq!(decode_times(&end), [(1, 1000)]);
    assert!(ends_where_its_boxes_end(&end));
}

#[test]
fn a_picture_lasts_until_the_next_where_those_between_are_left_out() {
    let scene = fragment(1, &SCENE);

    let ends = excerpt(&scene, |moment| [0, 3].contains(&moment.index)).expect("both ends");

    let decoded: Vec<_> = shown(&ends).iter().map(|shown| shown.decoded).collect();
    assert_eq!(decoded, [0, 1400]);
}

#[test]
fn an_excerpt_nothing_is_wanted_in_is_empty() {
    let scene = fragment(1, &SCENE);

    let nothing = excerpt(&scene, |_| false);

    assert_eq!(nothing, Some(Vec::new()));
}

#[test]
fn a_segment_that_cannot_be_taken_apart_has_no_excerpt() {
    assert_eq!(excerpt(&segment_at(3), |_| true), None);
    assert_eq!(last_decoded(&segment_at(3)), []);
}

#[test]
fn the_last_of_each_track_is_where_the_ones_before_it_end() {
    let last = last_decoded(&fragment(1, &SCENE));

    assert_eq!(last, [(1, 1400), (2, 2 * u64::from(SOUND_TICKS))]);
}
