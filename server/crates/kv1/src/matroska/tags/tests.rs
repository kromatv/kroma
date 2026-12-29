use super::super::testing::{element, value};
use super::*;
use crate::track::Codec;
use crate::track::testing::track;

fn said(track: u64, all: &[(&[u8], &[u8])]) -> Vec<u8> {
    let each = all
        .iter()
        .map(|(name, text)| element(SAID, &[&element(NAME, &[name]), &element(TEXT, &[text])]));
    let told: Vec<u8> = each.flatten().collect();
    element(
        TAG,
        &[&element(TARGET, &[&value(TARGET_TRACK, 70 + track)]), &told],
    )
}

fn entries() -> Vec<u8> {
    let entry = |number| {
        element(
            0xAE,
            &[
                &value(TRACK_NUMBER, number),
                &value(TRACK_NAME, 70 + number),
            ],
        )
    };
    [entry(1), entry(2)].concat()
}

fn counted(bytes: [&[u8]; 2]) -> Vec<u8> {
    let of = |number, bytes| {
        said(
            number,
            &[(b"NUMBER_OF_FRAMES", b"25"), (b"NUMBER_OF_BYTES", bytes)],
        )
    };
    [of(1, bytes[0]), of(2, bytes[1])].concat()
}

fn weighed(tags: &[u8], film: u64) -> Vec<Option<Weight>> {
    let mut tracks = [(1, Codec::H265), (2, Codec::Eac3)].map(|(number, codec)| Track {
        number,
        ..track(codec)
    });
    Tags {
        tags,
        tracks: &entries(),
    }
    .weigh(&mut tracks, film);
    tracks.iter().map(|track| track.weight).collect()
}

#[test]
fn each_track_is_told_what_its_samples_come_to() {
    let weights = weighed(&counted([b"900", b"60"]), 1000);

    let weight = |bytes| Some(Weight { samples: 25, bytes });
    assert_eq!(weights[0], weight(900));
}

#[test]
fn tags_left_from_a_longer_film_are_not_believed() {
    let tags = counted([b"900", b"60"]);

    assert_eq!(weighed(&tags, 959), [None, None]);
    assert_eq!(weighed(&tags, 1200), [None, None]);
}

#[test]
fn a_file_that_counts_only_some_of_its_tracks_counts_none() {
    let tags = said(
        1,
        &[(b"NUMBER_OF_FRAMES", b"25"), (b"NUMBER_OF_BYTES", b"990")],
    );

    assert_eq!(weighed(&tags, 1000), [None, None]);
}

#[test]
fn a_track_lasts_as_long_as_its_tag_says() {
    let tags = [
        said(1, &[(b"DURATION", b"00:01:02.500000000")]),
        said(2, &[(b"DURATION", b"soon")]),
    ];
    let (tags, tracks) = (tags.concat(), entries());
    let tags = Tags {
        tags: &tags,
        tracks: &tracks,
    };

    assert_eq!(
        (tags.lasting(1), tags.lasting(2), tags.lasting(3)),
        (Some(62.5), None, None)
    );
}

#[test]
fn a_count_that_is_no_number_counts_nothing() {
    assert_eq!(weighed(&counted([b"900", b"\xFF"]), 960), [None, None]);
    assert_eq!(weighed(&counted([b"900", b"some"]), 960), [None, None]);
}
