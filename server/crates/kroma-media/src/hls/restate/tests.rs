use super::super::leading::testing::{
    KEY, MOOF_BASED, NOT_KEY, Picture, carrying, ends_where_its_boxes_end, flagged, key, picture,
    shown, sound_bytes, sounds,
};
use super::super::params::testing::{AUD, idr, init, marked, pps, sample, slice, sps};
use super::super::retime::testing::mp4;
use super::*;

fn header() -> Config {
    Config::read(&init(&[sps(1), pps(20)])).expect("an H.264 header")
}

fn fragment(pictures: &[(Picture, Vec<Vec<u8>>)]) -> Vec<u8> {
    let (shown, units): (Vec<Picture>, Vec<Vec<u8>>) = pictures
        .iter()
        .map(|(shown, nals)| (*shown, sample(nals)))
        .unzip();
    carrying(0, &shown, &units)
}

fn sized(units: &[Vec<u8>]) -> Vec<u32> {
    units
        .iter()
        .map(|unit| u32::try_from(unit.len()).expect("a short unit"))
        .collect()
}

fn terse(flags: u32, words: &[u32], mdat: &[u8]) -> Vec<u8> {
    let first = usize::from(flags & FIRST_SAMPLE_FLAGS != 0);
    let header = if mdat[3] == 1 { 16 } else { 8 };
    let moof = |data: usize| {
        let fields: Vec<u8> = [words.len() - first, data]
            .map(|field| u32::try_from(field).expect("a short segment"))
            .iter()
            .chain(words)
            .flat_map(|word| word.to_be_bytes())
            .collect();
        let tfhd = flagged(b"tfhd", (0, MOOF_BASED), &1u32.to_be_bytes());
        let trun = flagged(b"trun", (0, 1 | flags), &fields);
        mp4(b"moof", &mp4(b"traf", &[tfhd, trun].concat()))
    };
    [moof(moof(0).len() + header).as_slice(), mdat].concat()
}

fn leaning() -> Vec<u8> {
    fragment(&[
        (key(1000, 0), vec![sps(1), pps(36), idr(1)]),
        (picture(1000, 0), vec![slice(2)]),
        (key(1000, 0), vec![idr(3)]),
        (picture(1000, 0), vec![slice(4)]),
    ])
}

fn payloads(segment: &[u8]) -> Vec<Vec<u8>> {
    shown(segment)
        .into_iter()
        .map(|shown| shown.payload)
        .collect()
}

fn restated_from(segment: Vec<u8>, before: &Sets) -> (Vec<u8>, Sets) {
    restated(segment, &header(), before)
}

fn after(nals: &[Vec<u8>]) -> Sets {
    carried(
        &fragment(&[(key(1000, 0), nals.to_vec())]),
        &header(),
        Sets::default(),
    )
}

#[test]
fn a_keyframe_leaning_on_sets_sent_before_it_carries_them() {
    let (served, _) = restated_from(leaning(), &Sets::default());

    let pictures = payloads(&served);
    assert_eq!(pictures[2], sample(&[pps(36), idr(3)]));
    assert_eq!(pictures[0], sample(&[sps(1), marked(pps(36), 2), idr(1)]));
    assert_eq!(pictures[3], sample(&[slice(4)]));
}

#[test]
fn the_sound_after_the_pictures_is_still_found_where_the_fragment_says() {
    let (served, _) = restated_from(leaning(), &Sets::default());

    assert_eq!(sounds(&served), (0..3).map(sound_bytes).collect::<Vec<_>>());
}

#[test]
fn the_segment_grows_by_the_sets_it_restates() {
    let original = leaning();

    let (served, _) = restated_from(original.clone(), &Sets::default());

    assert!(ends_where_its_boxes_end(&served));
    assert_eq!(served.len(), original.len() + sample(&[pps(36)]).len());
}

#[test]
fn sets_left_by_the_segment_before_are_restated_on_the_first_keyframe() {
    let opening = fragment(&[
        (key(1000, 0), vec![idr(1)]),
        (picture(1000, 0), vec![slice(2)]),
    ]);

    let (served, _) = restated_from(opening, &after(&[pps(36), idr(0)]));

    assert_eq!(payloads(&served)[0], sample(&[pps(36), idr(1)]));
}

#[test]
fn an_idr_the_fragment_does_not_flag_as_a_keyframe_still_carries_them() {
    let unflagged = fragment(&[(picture(1000, 0), vec![idr(1)])]);

    let (served, _) = restated_from(unflagged, &after(&[pps(36), idr(0)]));

    assert_eq!(payloads(&served)[0], sample(&[pps(36), idr(1)]));
}

#[test]
fn the_sets_go_in_after_an_access_unit_delimiter() {
    let delimited = fragment(&[(key(1000, 0), vec![AUD.to_vec(), idr(1)])]);

    let (served, _) = restated_from(delimited, &after(&[pps(36), idr(0)]));

    assert_eq!(
        payloads(&served)[0],
        sample(&[AUD.to_vec(), pps(36), idr(1)])
    );
}

#[test]
fn a_segment_whose_sets_match_its_header_is_served_byte_for_byte() {
    let matching = fragment(&[
        (key(1000, 0), vec![pps(20), idr(1)]),
        (key(1000, 0), vec![idr(2)]),
    ]);

    let (served, _) = restated_from(matching.clone(), &Sets::default());

    assert_eq!(served, matching);
}

#[test]
fn what_a_segment_leaves_in_effect_is_its_last_set_of_each_kind() {
    let same = fragment(&[
        (key(1000, 0), vec![sps(1), pps(36), idr(0)]),
        (key(1000, 0), vec![idr(0)]),
    ]);

    let left = carried(&leaning(), &header(), Sets::default());

    assert_eq!(left, carried(&same, &header(), Sets::default()));
}

#[test]
fn bytes_that_are_not_a_segment_are_handed_back_with_the_sets_they_came_with() {
    let before = after(&[pps(36), idr(0)]);

    let (served, left) = restated_from(b"not a segment".to_vec(), &before);

    assert_eq!(served, b"not a segment");
    assert_eq!(left, before);
}

#[test]
fn a_fragment_whose_mdat_is_not_where_its_sizes_say_is_served_as_it_came() {
    let mut broken = leaning();
    broken.truncate(broken.len() - 2);

    let (served, _) = restated_from(broken.clone(), &Sets::default());

    assert_eq!(served, broken);
}

#[test]
fn an_idr_bringing_back_a_set_replaced_since_the_last_idr_carries_it_under_another_mark() {
    let returning = fragment(&[
        (key(1000, 0), vec![sps(1), pps(20), idr(1)]),
        (picture(1000, 0), vec![slice(2)]),
        (key(1000, 0), vec![sps(1), pps(36), slice(3)]),
        (picture(1000, 0), vec![slice(4)]),
        (key(1000, 0), vec![sps(1), pps(20), idr(5)]),
    ]);

    let (served, _) = restated_from(returning, &Sets::default());

    let pictures = payloads(&served);
    assert_eq!(pictures[0], sample(&[sps(1), pps(20), idr(1)]));
    assert_eq!(pictures[2], sample(&[sps(1), marked(pps(36), 1), slice(3)]));
    assert_eq!(pictures[4], sample(&[sps(1), marked(pps(20), 2), idr(5)]));
}

#[test]
fn once_a_set_changes_in_band_each_idr_wears_the_other_mark_than_the_idr_before() {
    let idrs = fragment(&[
        (key(1000, 0), vec![pps(36), idr(1)]),
        (key(1000, 0), vec![pps(36), idr(2)]),
        (key(1000, 0), vec![pps(36), idr(3)]),
    ]);

    let (served, _) = restated_from(idrs, &Sets::default());

    assert_eq!(
        payloads(&served),
        [(2, 1), (3, 2), (2, 3)].map(|(mark, tag)| sample(&[marked(pps(36), mark), idr(tag)]))
    );
}

#[test]
fn the_mark_alternates_across_segments() {
    let next = fragment(&[(key(1000, 0), vec![pps(36), idr(2)])]);

    let (served, _) = restated_from(next, &after(&[pps(36), idr(1)]));

    assert_eq!(payloads(&served)[0], sample(&[marked(pps(36), 3), idr(2)]));
}

#[test]
fn a_set_restated_on_a_keyframe_between_idrs_wears_the_mark_of_that_keyframe() {
    let opening = fragment(&[(key(1000, 0), vec![slice(1)])]);

    let (served, _) = restated_from(opening, &after(&[pps(36), idr(0)]));

    assert_eq!(
        payloads(&served)[0],
        sample(&[marked(pps(36), 1), slice(1)])
    );
}

#[test]
fn the_header_set_is_restated_on_a_keyframe_whose_mark_differs_from_the_header() {
    let returned = fragment(&[
        (key(1000, 0), vec![pps(36), idr(0)]),
        (key(1000, 0), vec![pps(20), idr(0)]),
    ]);
    let opening = fragment(&[(key(1000, 0), vec![idr(1)])]);
    let before = carried(&returned, &header(), Sets::default());

    let (served, _) = restated_from(opening, &before);

    assert_eq!(payloads(&served)[0], sample(&[marked(pps(20), 2), idr(1)]));
}

#[test]
fn a_run_that_flags_its_first_picture_alone_has_one_keyframe() {
    let before = after(&[pps(36), idr(0)]);
    let run = |first: u32, units: &[Vec<u8>]| {
        let words = [vec![first], sized(units)].concat();
        terse(
            FIRST_SAMPLE_FLAGS | SIZE,
            &words,
            &mp4(b"mdat", &units.concat()),
        )
    };
    let units = [sample(&[slice(1)]), sample(&[slice(2)])];
    let leading = [sample(&[marked(pps(36), 1), slice(1)]), units[1].clone()];

    assert_eq!(
        restated_from(run(KEY, &units), &before).0,
        run(KEY, &leading)
    );
    assert_eq!(
        restated_from(run(NOT_KEY, &units), &before).0,
        run(NOT_KEY, &units)
    );
}

#[test]
fn a_segment_that_says_too_little_to_be_rewritten_is_served_as_it_came() {
    let keyframe = [sample(&[idr(1)])];
    let picture = [sample(&[slice(1)])];
    let mdat = |units: &[Vec<u8>]| mp4(b"mdat", &units.concat());
    let large = [
        b"\0\0\0\x01mdat".as_slice(),
        &(16 + keyframe[0].len()).to_be_bytes(),
        &keyframe[0],
    ]
    .concat();
    let unflagged = terse(SIZE, &sized(&picture), &mdat(&picture));
    let unsized_run = [
        terse(DURATION, &[1000], &mdat(&keyframe)),
        mp4(b"free", b""),
    ]
    .concat();
    let large = terse(SIZE, &sized(&keyframe), &large);

    for segment in [unflagged, unsized_run, large] {
        let (served, _) = restated_from(segment.clone(), &after(&[pps(36), idr(0)]));

        assert_eq!(served, segment);
    }
}
