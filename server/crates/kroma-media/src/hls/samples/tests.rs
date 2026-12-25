use super::super::boxes::top;
use super::super::fragment::tracks;
use super::super::leading::testing::flagged;
use super::super::retime::testing::{full, mp4};
use super::*;

const MOOF_BASED: u32 = 0x02_0000;

fn words(fields: &[u32]) -> Vec<u8> {
    fields.iter().flat_map(|field| field.to_be_bytes()).collect()
}

fn read(usual: (u32, &[u32]), run: (u32, &[u32])) -> Option<Vec<Sample>> {
    let tfhd = flagged(
        b"tfhd",
        (0, MOOF_BASED | usual.0),
        &[words(&[1]), words(usual.1)].concat(),
    );
    let trun = flagged(b"trun", (0, DATA_OFFSET | run.0), &words(run.1));
    let traf = [tfhd, full(b"tfdt", 1, &0u64.to_be_bytes()), trun].concat();
    let segment = mp4(b"moof", &mp4(b"traf", &traf));
    let moof = top(&segment, b"moof").expect("a fragment");
    let track = tracks(&segment, &moof).expect("a readable track").remove(0);
    samples_of(&segment, &track)
}

fn sample([duration, size, flags, offset]: [u32; 4]) -> Sample {
    Sample {
        duration,
        size,
        flags,
        offset,
    }
}

#[test]
fn a_sample_is_what_its_own_entry_says_of_it() {
    let run = DURATION | SIZE | SAMPLE_FLAGS | COMPOSITION;

    let samples = read((0, &[]), (run, &[2, 0, 10, 20, 30, 40, 11, 21, 31, 41]));

    assert_eq!(
        samples,
        Some(vec![sample([10, 20, 30, 40]), sample([11, 21, 31, 41])])
    );
}

#[test]
fn what_an_entry_leaves_out_is_what_the_fragment_says_of_every_sample() {
    let usual = USUAL_DURATION | USUAL_SIZE | USUAL_FLAGS;

    let samples = read((usual, &[10, 20, 30]), (0, &[2, 0]));

    assert_eq!(samples, Some(vec![sample([10, 20, 30, 0]); 2]));
}

#[test]
fn the_description_a_fragment_names_is_passed_over() {
    let usual = DESCRIPTION | USUAL_DURATION | USUAL_FLAGS;

    let samples = read((usual, &[99, 10, 30]), (SIZE, &[1, 0, 20]));

    assert_eq!(samples, Some(vec![sample([10, 20, 30, 0])]));
}

#[test]
fn the_flags_a_run_opens_with_are_those_of_its_first_sample_alone() {
    let usual = USUAL_DURATION | USUAL_SIZE | USUAL_FLAGS;

    let samples = read((usual, &[10, 20, 30]), (FIRST_SAMPLE_FLAGS, &[2, 0, 77]));

    assert_eq!(
        samples,
        Some(vec![sample([10, 20, 77, 0]), sample([10, 20, 30, 0])])
    );
}

#[test]
fn a_sample_nothing_measures_is_not_guessed_at() {
    let without_flags = read((USUAL_DURATION | USUAL_SIZE, &[10, 20]), (0, &[1, 0]));
    let without_size = read((USUAL_DURATION | USUAL_FLAGS, &[10, 30]), (0, &[1, 0]));
    let without_duration = read((USUAL_SIZE | USUAL_FLAGS, &[20, 30]), (0, &[1, 0]));

    assert_eq!(without_flags, None);
    assert_eq!(without_size, None);
    assert_eq!(without_duration, None);
}

#[test]
fn a_run_cut_short_is_not_read() {
    let usual = USUAL_DURATION | USUAL_FLAGS;

    assert_eq!(read((usual, &[10, 30]), (SIZE, &[2, 0, 20])), None);
}

#[test]
fn a_sample_is_shown_its_offset_after_it_is_decoded() {
    let ahead = sample([10, 20, 30, 40]);
    let behind = sample([10, 20, 30, u32::MAX]);

    assert_eq!(ahead.presented(100, 0), 140);
    assert_eq!(behind.presented(100, 1), 99);
}
