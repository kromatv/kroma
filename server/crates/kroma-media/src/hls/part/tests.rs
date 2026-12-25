use super::super::leading::testing::{
    Picture, SOUND_TICKS, ends_where_its_boxes_end, fragment, key, picture, picture_bytes, shown,
    sound_bytes, sounds,
};
use super::super::retime::testing::{decode_times, index_times, segment_at};
use super::super::boxes::top;
use super::*;

const SCENE: [Picture; 6] = [
    key(500, 1000),
    picture(500, 1500),
    picture(500, 0),
    picture(500, 500),
    picture(500, 1000),
    picture(500, 0),
];

fn parts(of: u32) -> Vec<Part> {
    (0..of).map(|at| Part { segment: 7, at, of }).collect()
}

fn cut(of: u32) -> Vec<Vec<u8>> {
    let scene = fragment(1, &SCENE);
    parts(of).iter().map(|part| part.out_of(&scene)).collect()
}

#[test]
fn a_segment_is_named_in_parts_no_longer_than_asked_for() {
    let names: Vec<String> = Part::all(7, 1.6, 0.5).map(Part::name).collect();

    assert_eq!(
        names,
        [
            "seg_00007.0of4.m4s",
            "seg_00007.1of4.m4s",
            "seg_00007.2of4.m4s",
            "seg_00007.3of4.m4s",
        ]
    );
}

#[test]
fn a_part_is_known_by_the_name_it_was_given() {
    for part in Part::all(12_345, 9.7, 0.5) {
        assert_eq!(Part::of_name(&part.name()), Some(part));
    }
}

#[test]
fn a_segment_is_one_part_at_least_and_a_long_one_is_not_cut_ever_finer() {
    assert_eq!(Part::all(0, 0.0, 0.5).count(), 1);
    assert_eq!(Part::all(0, 0.5, 0.5).count(), 1);
    assert_eq!(Part::all(0, 32.0, 0.5).count(), 64);
    assert_eq!(Part::all(0, 900.0, 0.5).count(), 64);
}

#[test]
fn a_name_nothing_gave_is_no_part() {
    let names = [
        "seg_00007.m4s",
        "seg_00007.4of4.m4s",
        "seg_00007.0of0.m4s",
        "seg_00007.0of65.m4s",
        "seg_00007.0of4.mp4",
        "seg_00007-00009.0of4.m4s",
        "init.0of4.m4s",
        "seg_00007.of4.m4s",
    ];

    for name in names {
        assert_eq!(Part::of_name(name), None, "{name}");
    }
    assert!(Part::of_name("seg_00007.63of64.m4s").is_some());
}

#[test]
fn a_part_lasts_its_share_of_the_segment() {
    let seconds: f64 = Part::all(0, 4.2, 0.5).map(|part| part.seconds(4.2)).sum();

    assert!((seconds - 4.2).abs() < 1e-9, "{seconds}");
}

#[test]
fn the_parts_hold_every_picture_and_every_sound_once_and_in_order() {
    let parts = cut(3);

    let pictures: Vec<_> = parts.iter().flat_map(|part| shown(part)).collect();
    let heard: Vec<_> = parts.iter().flat_map(|part| sounds(part)).collect();
    let payloads: Vec<_> = pictures.into_iter().map(|shown| shown.payload).collect();
    assert_eq!(payloads, (0..6).map(picture_bytes).collect::<Vec<_>>());
    assert_eq!(heard, (0..3).map(sound_bytes).collect::<Vec<_>>());
    assert!(parts.iter().all(|part| ends_where_its_boxes_end(part)));
}

#[test]
fn a_part_goes_on_from_the_one_before_on_both_clocks() {
    let clocks: Vec<_> = cut(3).iter().map(|part| decode_times(part)).collect();

    let sound = u64::from(SOUND_TICKS);
    assert_eq!(
        clocks,
        [
            [(1, 0), (2, 0)],
            [(1, 1000), (2, sound)],
            [(1, 2000), (2, 2 * sound)],
        ]
    );
}

#[test]
fn a_picture_is_shown_as_long_after_its_decoding_as_it_was() {
    let whole: Vec<i64> = shown(&fragment(1, &SCENE)).iter().map(delay).collect();

    let parts: Vec<i64> = cut(3).iter().flat_map(|part| shown(part)).map(|one| delay(&one)).collect();

    assert_eq!(parts, whole);
}

fn delay(shown: &super::super::leading::testing::Shown) -> i64 {
    shown.presented - shown.decoded
}

#[test]
fn a_track_with_nothing_in_a_part_is_left_out_of_it() {
    let clocks: Vec<_> = cut(6).iter().map(|part| decode_times(part).len()).collect();

    assert_eq!(clocks, [2, 1, 2, 1, 2, 1]);
}

#[test]
fn pictures_that_last_no_time_are_all_in_the_first_part() {
    let still = fragment(1, &[key(0, 0), picture(0, 0)]);

    let first = shown(&parts(2)[0].out_of(&still));

    let pictures: Vec<_> = first.into_iter().map(|shown| shown.payload).collect();
    assert_eq!(pictures, [picture_bytes(0), picture_bytes(1)]);
}

#[test]
fn what_cannot_be_taken_apart_is_whole_in_its_first_part() {
    let strange = segment_at(3);

    let cut: Vec<_> = parts(3).iter().map(|part| part.out_of(&strange)).collect();

    assert_eq!(cut, [strange, Vec::new(), Vec::new()]);
}

#[test]
fn the_index_of_the_whole_segment_is_not_repeated_in_a_part() {
    let scene = fragment(1, &SCENE);
    let sidx = index_of_segment();
    let indexed = [&scene[..16], &sidx, &scene[16..]].concat();

    let part = parts(3)[0].out_of(&indexed);

    assert_eq!(index_times(&part), []);
    assert_eq!(part[..16], scene[..16]);
}

fn index_of_segment() -> Vec<u8> {
    let whole = segment_at(0);
    let sidx = top(&whole, b"sidx").expect("an index");
    whole[sidx.start..sidx.inner().end].to_vec()
}

#[test]
fn a_part_writes_its_decode_time_in_64_bits_and_no_flag() {
    let part = &cut(3)[1];

    let at = part
        .windows(4)
        .position(|kind| kind == b"tfdt")
        .expect("a decode time")
        + 4;

    assert_eq!(part[at..at + 4], [1, 0, 0, 0]);
}
