use super::*;

use crate::mp4::boxes::{children, find, Kind};
use crate::mp4::fixture::{track, words};

fn placed(wide: bool) -> Placed {
    Placed {
        samples_per_chunk: vec![2, 2, 1],
        offsets: vec![100, 200, 300],
        wide,
    }
}

fn table(track: &Track, kind: &Kind) -> Option<Vec<u8>> {
    let stbl = stbl(track, &placed(false));
    find(&stbl[8..], kind)
        .unwrap()
        .map(|table| table.whole.to_vec())
}

#[test]
fn runs_folds_repeated_values() {
    let folded = runs([5, 5, 7, 5].into_iter());

    assert_eq!(folded, vec![(2, 5), (1, 7), (1, 5)]);
}

#[test]
fn a_table_holds_only_what_its_samples_need() {
    let mut plain = track(1000, &[(0, 10, 40), (10, 10, 40)]);
    plain.media.stsd = words(b"stsd", (0, 0), &[1]);

    let stbl = stbl(&plain, &placed(false));

    let kinds: Vec<Kind> = children(&stbl[8..])
        .unwrap()
        .iter()
        .map(|table| table.kind)
        .collect();
    assert_eq!(kinds, [*b"stsd", *b"stts", *b"stsc", *b"stsz", *b"stco"]);
}

#[test]
fn durations_are_written_as_runs() {
    let track = track(1000, &[(0, 1, 40), (1, 1, 40), (2, 1, 50)]);

    let stts = table(&track, b"stts");

    assert_eq!(stts, Some(words(b"stts", (0, 0), &[2, 2, 40, 1, 50])));
}

#[test]
fn composition_offsets_are_signed_only_when_one_is_negative() {
    let mut track = track(1000, &[(0, 1, 40), (1, 1, 40)]);
    track.samples[1].cto = 80;

    let unsigned = table(&track, b"ctts");
    track.samples[1].cto = -80;
    let signed = table(&track, b"ctts");

    let minus_eighty = (-80i32).cast_unsigned();
    assert_eq!(unsigned, Some(words(b"ctts", (0, 0), &[2, 1, 0, 1, 80])));
    assert_eq!(
        signed,
        Some(words(b"ctts", (1, 0), &[2, 1, 0, 1, minus_eighty]))
    );
}

#[test]
fn keyframes_are_numbered_from_one() {
    let mut track = track(1000, &[(0, 1, 40), (1, 1, 40), (2, 1, 40)]);
    track.samples[1].sync = false;

    let stss = table(&track, b"stss");

    assert_eq!(stss, Some(words(b"stss", (0, 0), &[2, 1, 3])));
}

#[test]
fn chunks_of_the_same_length_share_an_entry() {
    let track = track(1000, &[(0, 1, 40)]);

    let stsc = table(&track, b"stsc");

    assert_eq!(stsc, Some(words(b"stsc", (0, 0), &[2, 1, 2, 1, 3, 1, 1])));
}

#[test]
fn sizes_are_listed_one_by_one_unless_they_are_all_the_same() {
    let uniform = track(1000, &[(0, 7, 40), (7, 7, 40)]);
    let mixed = track(1000, &[(0, 7, 40), (7, 8, 40)]);

    let tables = [&uniform, &mixed].map(|track| table(track, b"stsz"));

    assert_eq!(tables[0], Some(words(b"stsz", (0, 0), &[7, 2])));
    assert_eq!(tables[1], Some(words(b"stsz", (0, 0), &[0, 2, 7, 8])));
}

#[test]
fn chunk_offsets_are_sixty_four_bits_in_a_wide_file() {
    let offsets = [false, true].map(|wide| chunk_offsets(&placed(wide)));

    assert_eq!(offsets[0], words(b"stco", (0, 0), &[3, 100, 200, 300]));
    assert_eq!(
        offsets[1],
        words(b"co64", (0, 0), &[3, 0, 100, 0, 200, 0, 300])
    );
}
