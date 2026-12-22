use super::*;

use crate::mp4::fixture::{track, write_temp};
use crate::mp4::layout::plan;

const LARGEST_SHORT: u32 = u32::MAX - 64 * 1024 * 1024;

fn holding(size: u32) -> Payload {
    Payload::of(plan(&[track(1000, &[(0, size, 10)])]))
}

#[test]
fn a_payload_counts_its_own_header_in_its_size() {
    let header = holding(10).header();

    assert_eq!(header, [&18u32.to_be_bytes()[..], b"mdat"].concat());
}

#[test]
fn a_payload_near_four_gigabytes_takes_a_long_size() {
    let headers = [LARGEST_SHORT, LARGEST_SHORT + 1].map(|size| holding(size).header());

    let long_size = (u64::from(LARGEST_SHORT) + 1 + 16).to_be_bytes();
    assert_eq!(headers[0].len(), 8);
    assert_eq!(
        headers[1],
        [&1u32.to_be_bytes()[..], b"mdat", &long_size].concat()
    );
}

#[test]
fn a_track_is_told_where_each_of_its_own_chunks_lands() {
    let video = track(1000, &[(0, 10, 600), (10, 10, 600), (500, 30, 100)]);
    let audio = track(1000, &[(0, 5, 100)]);
    let payload = Payload::of(plan(&[video, audio]));

    let placed = [0, 1].map(|index| payload.placed(index, 1000));

    assert_eq!(placed[0].samples_per_chunk, [2, 1]);
    assert_eq!(placed[0].offsets, [1000, 1025]);
    assert_eq!(placed[1].samples_per_chunk, [1]);
    assert_eq!(placed[1].offsets, [1020]);
    assert!(!placed[0].wide);
}

#[test]
fn the_samples_are_copied_from_where_the_input_holds_them() {
    let (_dir, input) = write_temp("input.mp4", b"..abc.de");
    let payload = Payload::of(plan(&[track(1000, &[(2, 3, 10), (6, 2, 10)])]));
    let mut out = Vec::new();

    payload.copy(&mut [input], &mut out).unwrap();

    assert_eq!(out, b"abcde");
}

#[test]
fn an_input_that_ends_inside_a_sample_is_refused() {
    let (_dir, input) = write_temp("input.mp4", b"..ab");
    let payload = Payload::of(plan(&[track(1000, &[(2, 3, 10)])]));

    let copied = payload.copy(&mut [input], &mut Vec::new());

    assert_eq!(
        copied.unwrap_err().to_string(),
        "an input ended inside a sample"
    );
}
