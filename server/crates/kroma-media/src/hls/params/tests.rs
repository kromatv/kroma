use super::testing::{AUD, idr, init, marked, pps, sample, slice, sps};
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
fn units_that_are_no_picture_leave_the_sets_after_them_its_own() {
    let carried = carrying(&[pps(36)]);

    for unit in [vec![], vec![0x60, 1]] {
        let sent = sample(&[unit, pps(40), idr(2)]);

        assert!(header()
            .restating(&carried, &header().access(&sent))
            .is_empty());
    }
}

#[test]
fn a_replaced_sequence_set_is_restated_whole() {
    let carried = carrying(&[sps(2)]);

    let restated = header().restating(&carried, &header().access(&sample(&[idr(2)])));

    assert_eq!(restated, prefixed(&sps(2)));
}

#[test]
fn the_mark_a_header_declares_is_the_one_on_its_picture_sets() {
    let declared = |sets: &[Vec<u8>]| Config::read(&init(sets)).expect("a header").declared_stamp;

    assert_eq!(declared(&[sps(1), marked(pps(20), 1)]), 1);
    assert_eq!(declared(&[sps(1)]), 3);
}

#[test]
fn a_header_set_sent_again_under_another_mark_stamps_nothing() {
    let sent = sample(&[marked(pps(20), 1), idr(2)]);
    let mut access = header().access(&sent);

    header().stamp(&mut Sets::default(), &mut access);

    assert_eq!(access.stamp, None);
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
fn a_three_is_an_escape_only_after_two_zeros() {
    assert_eq!(golomb(&[0x00, 0x03, 0x00, 0x00]), Some(24_575));
    assert_eq!(golomb(&[0x00, 0x01, 0x00, 0x03]), Some(32_768));
}

#[test]
fn an_id_of_more_than_32_bits_is_not_read() {
    assert_eq!(golomb(&[0, 0, 0, 0, 0x80, 0, 0, 0, 0]), None);
}

#[test]
fn an_id_cut_short_is_not_read() {
    assert_eq!(golomb(&[0x00, 0x01]), None);
    assert_eq!(golomb(&[0x00; 5]), None);
}
