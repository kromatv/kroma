mod fragments;
mod samples;

use super::*;

use crate::mp4::body::boxed;
use crate::mp4::boxes::Kind;
use crate::mp4::fixture::{audio_fragments, video_fragments, video_init, words, write_temp};

const NON_SYNC: u32 = 0x0001_0000;
const BASE_IS_MOOF: u32 = 0x0002_0000;

fn read(bytes: &[u8]) -> Result<Track> {
    let (_dir, mut file) = write_temp("stream.mp4", bytes);
    read_track(&mut file)
}

fn refusal(bytes: &[u8]) -> String {
    match read(bytes) {
        Ok(track) => format!("read {} samples", track.samples.len()),
        Err(error) => format!("{error:#}"),
    }
}

fn after_init(fragments: &[&[&[u8]]]) -> Vec<u8> {
    let mut file = video_init();
    for trafs in fragments {
        file.extend(boxed(b"moof", trafs));
    }
    file
}

fn read_trafs(trafs: &[&[u8]]) -> Track {
    read(&after_init(&[trafs])).unwrap()
}

fn traf(parts: &[&[u8]]) -> Vec<u8> {
    boxed(b"traf", parts)
}

fn placed(track: &Track) -> Vec<(u64, u32)> {
    let moof = video_init().len() as u64;
    track
        .samples
        .iter()
        .map(|sample| (sample.offset - moof, sample.size))
        .collect()
}

fn durations(track: &Track) -> Vec<u32> {
    track.samples.iter().map(|sample| sample.duration).collect()
}

fn sync(track: &Track) -> Vec<bool> {
    track.samples.iter().map(|sample| sample.sync).collect()
}

fn position(bytes: &[u8], kind: &Kind) -> usize {
    bytes.windows(4).position(|found| found == kind).unwrap()
}

fn without(mut bytes: Vec<u8>, kind: &Kind) -> Vec<u8> {
    let at = position(&bytes, kind);
    bytes[at..at + 4].copy_from_slice(b"skip");
    bytes
}

fn with_word(mut bytes: Vec<u8>, kind: &Kind, (word, value): (usize, u32)) -> Vec<u8> {
    let at = position(&bytes, kind) + 4 + word * 4;
    bytes[at..at + 4].copy_from_slice(&value.to_be_bytes());
    bytes
}

fn box_ends(bytes: &[u8]) -> Vec<usize> {
    let mut ends = vec![0];
    while let Some(size) = bytes
        .get(ends[ends.len() - 1]..)
        .and_then(<[u8]>::first_chunk)
    {
        ends.push(ends[ends.len() - 1] + u32::from_be_bytes(*size) as usize);
    }
    ends
}

#[test]
fn every_sample_of_every_fragment_is_found_where_its_bytes_are() {
    let input = video_fragments();

    let track = read(&input.bytes).unwrap();

    let found: Vec<Vec<u8>> = track
        .samples
        .iter()
        .map(|s| input.bytes[s.offset as usize..(s.offset + u64::from(s.size)) as usize].to_vec())
        .collect();
    assert_eq!(found, input.samples);
}

#[test]
fn a_sample_flagged_non_sync_is_not_a_keyframe() {
    let input = video_fragments();

    let track = read(&input.bytes).unwrap();

    assert_eq!(sync(&track), vec![true, false, false, true, false, false]);
}

#[test]
fn durations_come_from_the_fragment_defaults_when_the_run_names_none() {
    let input = audio_fragments();

    let track = read(&input.bytes).unwrap();

    assert_eq!(durations(&track), vec![1024; 8]);
    assert_eq!(&track.media.handler, b"soun");
}

#[test]
fn the_edit_list_of_the_init_segment_is_kept() {
    let input = video_fragments();

    let track = read(&input.bytes).unwrap();

    let edits: Vec<(u64, i64, u32)> = track
        .edits
        .iter()
        .map(|edit| (edit.segment_duration, edit.media_time, edit.rate))
        .collect();
    assert_eq!(edits, vec![(0, 1001, 0x0001_0000)]);
}

#[test]
fn the_movie_header_gives_the_picture_the_language_and_the_timescales() {
    let input = video_fragments();

    let track = read(&input.bytes).unwrap();

    assert_eq!((track.width >> 16, track.height >> 16), (1920, 1080));
    assert_eq!(track.media.language, 0x55c4);
    assert_eq!(
        (track.media.timescale, track.movie_timescale),
        (24000, 24000)
    );
}

#[test]
fn a_movie_header_without_one_of_its_boxes_is_refused_by_name() {
    let kinds = [
        b"mvhd", b"trak", b"tkhd", b"mdia", b"mdhd", b"hdlr", b"minf", b"dinf", b"stbl", b"stsd",
    ];

    let refusals = kinds.map(|kind| refusal(&without(video_fragments().bytes, kind)));

    let expected =
        kinds.map(|kind| format!("no {} box", std::str::from_utf8(kind.as_slice()).unwrap()));
    assert_eq!(refusals, expected);
}

#[test]
fn a_movie_header_without_a_media_header_is_refused() {
    let bytes = without(video_fragments().bytes, b"vmhd");

    let refused = refusal(&bytes);

    assert_eq!(refused, "no media header box");
}

#[test]
fn a_file_without_a_movie_header_is_refused() {
    let bytes = without(video_fragments().bytes, b"moov");

    let refused = refusal(&bytes);

    assert_eq!(refused, "no moov box");
}

#[test]
fn a_movie_header_with_no_edit_list_and_no_track_defaults_is_read() {
    let bytes = [b"elst", b"mvex"]
        .into_iter()
        .fold(video_fragments().bytes, without);

    let track = read(&bytes).unwrap();

    assert!(track.edits.is_empty());
    assert_eq!(track.samples.len(), 6);
}

#[test]
fn a_timescale_of_zero_is_refused_in_either_header() {
    let input = video_fragments().bytes;

    let refusals = [b"mvhd", b"mdhd"].map(|kind| refusal(&with_word(input.clone(), kind, (3, 0))));

    assert_eq!(refusals, ["a timescale of zero"; 2]);
}

#[test]
fn a_stream_with_no_sample_is_refused_with_its_handler() {
    let refused = refusal(&video_init());

    assert_eq!(refused, "the vide track holds no samples");
}

#[test]
fn a_movie_header_larger_than_sixteen_megabytes_is_refused() {
    let bytes = boxed(b"moov", &[&vec![0; 16 * 1024 * 1024]]);

    let refused = refusal(&bytes);

    assert_eq!(
        refused,
        "a moov box of 16777224 bytes is larger than this remuxer reads"
    );
}

#[test]
fn a_stream_cut_inside_a_box_is_always_refused() {
    let whole = video_fragments().bytes;
    let ends = box_ends(&whole);

    let read_inside_a_box: Vec<usize> = (0..whole.len())
        .filter(|cut| !ends.iter().any(|end| (*end..end + 8).contains(cut)))
        .filter(|cut| read(&whole[..*cut]).is_ok())
        .collect();

    assert_eq!(read_inside_a_box, Vec::<usize>::new());
}
