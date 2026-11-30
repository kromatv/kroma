use super::testing::{AUD, idr, init, pps, sample, slice, sps};
use super::*;

fn header() -> Config {
    Config::read(&init(&[sps(1), pps(20)])).expect("an H.264 header")
}

fn carrying(nals: &[Vec<u8>]) -> Sets {
    let mut sets = Sets::default();
    sets.carry(&header().access(&sample(nals)));
    sets
}

fn prefixed(nal: &[u8]) -> Vec<u8> {
    sample(&[nal.to_vec()])
}

#[test]
fn the_header_names_the_track_it_describes() {
    let config = header();

    assert_eq!(config.track, 1);
}

#[test]
fn an_init_with_no_h264_track_has_no_header() {
    let audio = super::super::retime::testing::init(&[(2, 48_000)]);

    assert!(Config::read(&audio).is_none());
}

#[test]
fn a_keyframe_leaning_on_a_set_the_header_does_not_hold_restates_it() {
    let carried = carrying(&[sps(1), pps(36), idr(1)]);
    let unit = sample(&[idr(2)]);
    let access = header().access(&unit);

    let restated = header().restating(&carried, &access);

    assert!(access.keyframe);
    assert_eq!(restated, prefixed(&pps(36)));
}

#[test]
fn a_set_the_header_already_holds_is_not_restated() {
    let carried = carrying(&[sps(1), pps(20), idr(1)]);

    let restated = header().restating(&carried, &header().access(&sample(&[idr(2)])));

    assert!(restated.is_empty());
}

#[test]
fn a_set_differing_from_the_header_only_by_trailing_zeros_is_not_restated() {
    let padded = [pps(20), vec![0, 0]].concat();
    let carried = carrying(&[sps(1), padded, idr(1)]);

    let restated = header().restating(&carried, &header().access(&sample(&[idr(2)])));

    assert!(restated.is_empty());
}

#[test]
fn a_keyframe_sending_its_own_sets_needs_none_restated() {
    let carried = carrying(&[pps(36)]);

    let restated = header().restating(&carried, &header().access(&sample(&[pps(40), idr(2)])));

    assert!(restated.is_empty());
}

#[test]
fn a_set_sent_after_the_picture_does_not_count_as_its_own() {
    let carried = carrying(&[pps(36)]);

    let restated = header().restating(&carried, &header().access(&sample(&[idr(2), pps(40)])));

    assert_eq!(restated, prefixed(&pps(36)));
}

#[test]
fn the_sets_go_after_an_access_unit_delimiter() {
    let unit = sample(&[AUD.to_vec(), idr(2)]);

    let access = header().access(&unit);

    assert_eq!(access.opening, 4 + AUD.len());
    assert!(access.keyframe);
}

#[test]
fn a_picture_that_is_not_an_idr_is_not_a_keyframe_by_its_units() {
    let unit = sample(&[slice(2)]);

    let access = header().access(&unit);

    assert!(!access.keyframe);
    assert_eq!(access.opening, 0);
}

#[test]
fn sets_are_told_apart_by_their_ids() {
    let carried = carrying(&[pps(36), vec![0x68, 0x40, 50]]);

    let restated = header().restating(&carried, &header().access(&sample(&[idr(2)])));

    assert_eq!(restated, prefixed(&pps(36)));
}

#[test]
fn a_header_with_two_byte_lengths_prefixes_two_bytes() {
    let mut record = init(&[pps(20)]);
    let at = record.len() - 8;
    record[at] = 0xfd;
    let config = Config::read(&record).expect("an H.264 header");

    let restated = config.restating(
        &carrying(&[pps(36)]),
        &config.access(&[0, 3, 0x65, 0x88, 2]),
    );

    assert_eq!(restated, [[0, 3].as_slice(), &pps(36)].concat());
}

#[test]
fn a_set_too_long_for_the_length_field_is_not_restated() {
    let config = Config {
        track: 1,
        length: 1,
        sets: carrying(&[pps(20)]),
        declared_stamp: 3,
    };

    assert!(config.prefixed(&[0x68; 300]).is_empty());
}

#[test]
fn an_emulation_prevention_byte_is_not_read_as_part_of_an_id() {
    let id = golomb(&[0x00, 0x00, 0x03, 0x01, 0xff, 0xff, 0xfe]);

    assert_eq!(id, Some((1 << 24) - 2));
}

#[test]
fn an_id_cut_short_is_not_read() {
    assert_eq!(golomb(&[0x00, 0x01]), None);
    assert_eq!(golomb(&[0x00; 5]), None);
}
