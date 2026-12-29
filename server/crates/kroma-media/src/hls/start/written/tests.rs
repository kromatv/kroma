use kroma_testing::TempDir;

use super::{begins, first_shown};
use crate::hls::shelf::Shelf;
use crate::hls::delay::testing::{dubbed, edits, movie, trak};
use crate::hls::retime::testing::{full, mp4, AUDIO, VIDEO};

const EVERY_FIELD: u32 = 0x0f01;
const NO_COMPOSITION: u32 = 0x0701;
const OFFSET_ALONE: u32 = 0x0801;
const FIRST_SAMPLE_MARKED: u32 = 0x0805;

struct Fragment<'a> {
    track: u32,
    decoded: u64,
    version: u8,
    flags: u32,
    fields: &'a [u32],
}

impl Fragment<'_> {
    fn traf(&self) -> Vec<u8> {
        let words: Vec<u8> = [(u32::from(self.version) << 24) | self.flags, 1]
            .iter()
            .chain(self.fields)
            .flat_map(|word| word.to_be_bytes())
            .collect();
        let boxes = [
            full(b"tfhd", 0, &self.track.to_be_bytes()),
            full(b"tfdt", 1, &self.decoded.to_be_bytes()),
            mp4(b"trun", &words),
        ];
        mp4(b"traf", &boxes.concat())
    }
}

fn segment(fragments: &[Fragment<'_>]) -> Vec<u8> {
    let trafs: Vec<u8> = fragments.iter().flat_map(Fragment::traf).collect();
    [mp4(b"moof", &trafs), mp4(b"mdat", &[0; 32])].concat()
}

fn picture(flags: u32, fields: &[u32]) -> Vec<u8> {
    segment(&[Fragment {
        track: VIDEO.0,
        decoded: 0,
        version: 0,
        flags,
        fields,
    }])
}

fn filmed(entries: &[(u64, i64)]) -> Vec<u8> {
    movie(&[trak(VIDEO, edits(0, entries))])
}

fn on_disk(init: &[u8], segment: &[u8]) -> TempDir {
    let dir = kroma_testing::temp_dir("hls-first-shown");
    std::fs::write(dir.path().join("init.mp4"), init).expect("an init");
    std::fs::write(dir.path().join("seg_00000.m4s"), segment).expect("a segment");
    dir
}

#[test]
fn a_picture_held_back_by_its_edit_list_begins_where_the_list_puts_it() {
    let init = filmed(&[(60_006, -1), (0, 1_328)]);
    let segment = picture(EVERY_FIELD, &[4_560, 504, 107_590, 33_554_432, 1_328]);

    assert_eq!(begins(&init, &segment), Some(60.006));
}

#[test]
fn a_picture_shown_after_it_is_decoded_begins_when_it_is_shown() {
    let init = filmed(&[(10_000, -1), (0, 0)]);
    let segment = picture(EVERY_FIELD, &[4_560, 504, 107_590, 33_554_432, 8_000]);

    assert_eq!(begins(&init, &segment), Some(10.5));
}

#[test]
fn an_edit_list_that_only_trims_the_media_takes_its_trim_off_the_clock() {
    let init = filmed(&[(0, 4_000)]);
    let segment = picture(EVERY_FIELD, &[4_560, 504, 107_590, 33_554_432, 12_000]);

    assert_eq!(begins(&init, &segment), Some(0.5));
}

#[test]
fn a_picture_with_no_edit_list_begins_on_its_segment_s_clock() {
    let init = movie(&[trak(VIDEO, Vec::new())]);
    let segment = segment(&[Fragment {
        track: VIDEO.0,
        decoded: 672_000,
        version: 0,
        flags: NO_COMPOSITION,
        fields: &[4_560, 504, 107_590, 33_554_432],
    }]);

    assert_eq!(begins(&init, &segment), Some(42.0));
}

#[test]
fn a_picture_shown_before_its_clock_reads_its_offset_as_signed() {
    let init = movie(&[trak(VIDEO, Vec::new())]);
    let segment = segment(&[Fragment {
        track: VIDEO.0,
        decoded: 32_000,
        version: 1,
        flags: OFFSET_ALONE,
        fields: &[4_560, (-8_000i32).cast_unsigned()],
    }]);

    assert_eq!(begins(&init, &segment), Some(1.5));
}

#[test]
fn a_first_sample_marked_on_its_own_moves_the_offset_read_after_it() {
    let init = movie(&[trak(VIDEO, Vec::new())]);
    let segment = picture(FIRST_SAMPLE_MARKED, &[4_560, 33_554_432, 16_000]);

    assert_eq!(begins(&init, &segment), Some(1.0));
}

#[test]
fn the_picture_is_told_from_the_sound_beside_it() {
    let init = movie(&[
        trak(AUDIO, edits(0, &[(1_071, -1), (0, 0)])),
        trak(VIDEO, edits(0, &[(2_000, -1), (0, 0)])),
    ]);
    let sound = Fragment {
        track: AUDIO.0,
        decoded: 480_000,
        version: 0,
        flags: OFFSET_ALONE,
        fields: &[9_120, 96_000],
    };
    let shown = Fragment {
        track: VIDEO.0,
        decoded: 16_000,
        version: 0,
        flags: OFFSET_ALONE,
        fields: &[4_560, 8_000],
    };

    assert_eq!(begins(&init, &segment(&[sound, shown])), Some(3.5));
}

#[test]
fn a_time_between_two_ticks_is_told_to_the_microsecond() {
    let init = filmed(&[(83, -1), (0, 0)]);
    let segment = picture(EVERY_FIELD, &[4_560, 504, 107_590, 33_554_432, 1]);

    assert_eq!(begins(&init, &segment), Some(0.083_063));
}

#[test]
fn a_picture_shown_at_the_very_start_begins_at_zero() {
    let init = filmed(&[(0, 8_000)]);
    let segment = picture(EVERY_FIELD, &[4_560, 504, 107_590, 33_554_432, 8_000]);

    assert_eq!(begins(&init, &segment), Some(0.0));
}

#[test]
fn a_picture_trimmed_past_its_own_start_has_no_beginning_to_tell() {
    let init = filmed(&[(0, 16_000)]);
    let segment = picture(EVERY_FIELD, &[4_560, 504, 107_590, 33_554_432, 8_000]);

    assert_eq!(begins(&init, &segment), None);
}

#[test]
fn a_program_with_no_picture_has_no_beginning_to_tell() {
    let init = movie(&[trak(AUDIO, Vec::new())]);
    let segment = segment(&[Fragment {
        track: AUDIO.0,
        decoded: 480_000,
        version: 0,
        flags: OFFSET_ALONE,
        fields: &[9_120, 0],
    }]);

    assert_eq!(begins(&init, &segment), None);
}

#[tokio::test]
async fn a_session_is_read_out_of_its_init_and_its_first_segment() {
    let segment = picture(EVERY_FIELD, &[4_560, 504, 107_590, 33_554_432, 1_328]);
    let dir = on_disk(&dubbed(), &segment);

    assert_eq!(first_shown(&Shelf::Folder(dir.path().to_path_buf())).await, Some(0.083));
}

#[tokio::test]
async fn a_session_with_no_segment_yet_has_no_beginning_to_tell() {
    let dir = kroma_testing::temp_dir("hls-first-shown-empty");

    assert_eq!(first_shown(&Shelf::Folder(dir.path().to_path_buf())).await, None);
}
