use super::*;
use crate::aac::testing::{Fields, Sound, hisses};
use crate::aac::{Decoder, Stream};
use crate::bits::testing::written;
use crate::reader::Reader;

/// Almost four seconds of tones and of noise in stereo, with random high notes over them that
/// are told in another way every four samples.
const EVERY: Sound = Sound {
    packets: include_bytes!("every.packets"),
    by_ffmpeg: include_bytes!("every.sound"),
    apart: 53,
};
/// The same for two seconds of one channel, heard from both speakers.
const ALONE: Sound = Sound {
    packets: include_bytes!("alone.packets"),
    by_ffmpeg: include_bytes!("alone.sound"),
    apart: 53,
};

const ONE: [u8; 2] = [0x13, 0x08];
const TWO: [u8; 2] = [0x13, 0x10];
const SIX: [u8; 2] = [0x13, 0x30];

fn heard<const SPEAKERS: usize>(config: [u8; 2], blocks: &[Vec<u8>]) -> Vec<[f32; SPEAKERS]> {
    let stream = Stream::of(&config).expect("a stream");
    let mut decoder = Decoder::<SPEAKERS>::new(&stream);
    let mut sound = Vec::new();
    for block in blocks {
        decoder.read(block, &mut sound);
    }
    sound.as_chunks().0.to_vec()
}

fn blocks(sound: &Sound) -> Vec<Vec<u8>> {
    sound.blocks().into_iter().map(<[u8]>::to_vec).collect()
}

// The bits of the only element of `block`, with what fills it up, as the `nth` of its kind.
fn element(block: &[u8], nth: u32) -> Fields {
    const NAMED: usize = 7;
    const END: u32 = 3;
    let last = block[block.len() - 1];
    let until = 8 * block.len() - last.trailing_zeros() as usize - END as usize;
    let mut bits = Bits::at(block, 0);
    let kind = bits.take(3);
    bits.skip(NAMED - 3);
    let all = (NAMED..until).map(|_| (bits.take(1), 1));
    [(kind, 3), (nth, 4)].into_iter().chain(all).collect()
}

#[test]
fn every_way_to_tell_high_notes_is_heard_as_ffmpeg_plays_it() {
    let pair = heard(TWO, &blocks(&EVERY));
    let alone = heard(ONE, &blocks(&ALONE));

    EVERY.assert_heard(&pair);
    ALONE.assert_heard(&alone);
}

#[test]
fn each_element_of_a_track_has_high_notes_of_its_own() {
    const SILENT_BASS: [(u32, u32); 3] = [(3, 3), (0, 4), (0, 8 + 1 + 2 + 1 + 6 + 1 + 3)];
    const END: (u32, u32) = (7, 3);
    let (pair, alone) = (blocks(&EVERY), blocks(&ALONE));
    let count = alone.len();
    let (front, around) = (&pair[..count], &pair[count - 2..][..count]);
    let all: Vec<Vec<u8>> = (0..count)
        .map(|at| {
            let each = [
                element(&alone[at], 0),
                element(&front[at], 0),
                element(&around[at], 1),
            ];
            written(&[&each.concat()[..], &SILENT_BASS, &[END]].concat())
        })
        .collect();

    let six = heard::<6>(SIX, &all);

    let of = |config, blocks: &[Vec<u8>]| heard::<6>(config, blocks);
    let (middle, front, around) = (of(ONE, &alone), of(TWO, front), of(TWO, around));
    let expected = (0..six.len()).map(|at| {
        let [left, _, right, ..] = front[at];
        let [behind_left, _, behind_right, ..] = around[at];
        [left, middle[at][1], right, behind_left, behind_right, 0.0]
    });
    assert!(six.into_iter().eq(expected));
}

#[test]
fn a_track_is_read_once_its_first_samples_say_how_its_high_notes_are_told() {
    const EMPTY: &[u8] = &[0xE0];
    let blocks = EVERY.blocks();
    let read = |few: &[&[u8]]| Stream::of(&TWO)?.told_by(few.iter());

    let known = read(&[EMPTY, blocks[0]]).expect("a track");

    assert_eq!(read(&[EMPTY, EMPTY]), None);
    assert_eq!(read(&[]), None);
    let mut late = Decoder::<2>::new(&known);
    let mut sound = Vec::new();
    late.read(blocks[0], &mut sound);
    assert!(sound == heard::<2>(TWO, &[blocks[0].to_vec()]).as_flattened());
}

#[test]
fn high_notes_told_late_are_heard_from_the_first_sample_on() {
    const LATE: usize = 20;
    let blocks = EVERY.blocks();
    let untold = blocks[1..3].repeat(LATE / 2);
    let read = |few: &[&[u8]]| Stream::of(&TWO)?.told_by(few.iter());

    let known = read(&[&untold[..], &blocks[3..]].concat());

    assert_eq!(read(&untold), None);
    assert!(known.is_some());
    assert_eq!(known, read(&blocks[3..4]));
}

#[test]
fn a_track_is_not_read_by_what_does_not_read_all_that_came_before() {
    const TOO_SHORT: [(u32, u32); 4] = [(6, 3), (1, 4), (13, 4), (0, 4)];
    const END: (u32, u32) = (7, 3);
    let telling = ALONE.blocks()[0];
    let with = |fill: &[(u32, u32)]| {
        let before = written(&[&hisses(40)[..], fill, &[END]].concat());
        Stream::of(&ONE)?.told_by([&before[..], telling].iter())
    };

    assert!(with(&[]).is_some());
    assert_eq!(with(&TOO_SHORT), None);
}

#[test]
fn what_follows_a_damaged_sample_is_heard_as_if_it_came_first() {
    let blocks = blocks(&EVERY);
    let half = blocks[3][..blocks[3].len() / 2].to_vec();
    let whole = heard::<2>(TWO, &blocks[4..8]);

    let damaged = heard::<2>(TWO, &[&blocks[..3], &[half], &blocks[4..8]].concat());

    let (silent, after) = damaged[3 * 2048..].split_at(2048);
    assert!(
        silent[1024..]
            .iter()
            .all(|[left, right]| left.abs() + right.abs() < 1e-3),
        "{:?}",
        silent.iter().map(|s| s[0].abs()).fold(0.0, f32::max)
    );
    let most = after
        .iter()
        .zip(&whole)
        .map(|(one, by)| (one[0] - by[0]).abs())
        .fold(0.0, f32::max);
    assert!(most < 1e-3, "{most}");
}

#[test]
fn what_else_fills_a_sample_up_is_passed() {
    const END: (u32, u32) = (7, 3);
    const NOTHING: [(u32, u32); 2] = [(6, 3), (0, 4)];
    const OTHER: [(u32, u32); 4] = [(6, 3), (2, 4), (1, 4), (0xFFF, 12)];
    const TOO_SHORT: [(u32, u32); 4] = [(6, 3), (1, 4), (13, 4), (0, 4)];
    let first = ALONE.blocks()[0].to_vec();
    let with = |fill: &[(u32, u32)]| {
        let block = written(&[&hisses(40)[..], fill, &[END]].concat());
        heard::<2>(ONE, &[first.clone(), block])
    };

    let alone = with(&[]);

    assert!(with(&NOTHING) == alone);
    assert!(with(&OTHER) == alone);
    assert!(with(&TOO_SHORT) != alone);
}
