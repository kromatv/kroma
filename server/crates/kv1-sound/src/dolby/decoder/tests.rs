use std::f64::consts::PI;

use super::super::testing::{self, loudest, plan};
use super::*;
use crate::check::testing::checked;

// Two tenths of a second of tones, one for each channel, as ffmpeg codes them.
const SIX_TONES: &[u8] = include_bytes!("six-tones.ac3");
const TWO_TONES: &[u8] = include_bytes!("two-tones.eac3");
const SIZE: usize = 896;
const LASTS: usize = 1536;

fn decode(bytes: &[u8]) -> Vec<f32> {
    let mut sound = Vec::new();
    Decoder::<2>::new().read(bytes, &mut sound);
    sound
}

fn side(sound: &[f32], side: usize) -> Vec<f64> {
    sound
        .iter()
        .skip(side)
        .step_by(2)
        .map(|sample| f64::from(*sample) / 32_768.0)
        .collect()
}

// How loud a tone of `hertz` is in the middle of `side`.
fn tone(side: &[f64], hertz: f64) -> f64 {
    let middle = &side[1920..1920 + 4800];
    let turn = |at: usize| 2.0 * PI * hertz * at as f64 / 48_000.0;
    let sum = |wave: fn(f64) -> f64| -> f64 {
        middle
            .iter()
            .enumerate()
            .map(|(at, sample)| sample * wave(turn(at)))
            .sum()
    };
    sum(f64::sin).hypot(sum(f64::cos)) * 2.0 / middle.len() as f64
}

fn has_tones(side: &[f64], tones: &[(f64, f64)]) {
    for (hertz, expected) in tones {
        let tone = tone(side, *hertz);
        assert!(
            (tone - expected).abs() < 0.003,
            "{hertz} Hz: {tone}, not {expected}"
        );
    }
}

#[test]
fn six_channels_are_mixed_into_two() {
    const CENTER: f64 = 0.25 * 0.594_6;
    const AROUND: f64 = 0.2 * 0.5;

    let sound = decode(SIX_TONES);

    assert_eq!(sound.len(), SIX_TONES.len() / SIZE * LASTS * 2);
    let bass = (60.0, 0.0);
    has_tones(
        &side(&sound, 0),
        &[
            (440.0, 0.4),
            (1000.0, 0.0),
            (3000.0, CENTER),
            bass,
            (700.0, AROUND),
            (5000.0, 0.0),
        ],
    );
    has_tones(
        &side(&sound, 1),
        &[
            (440.0, 0.0),
            (1000.0, 0.3),
            (3000.0, CENTER),
            bass,
            (700.0, 0.0),
            (5000.0, AROUND),
        ],
    );
}

#[test]
fn an_enhanced_track_keeps_its_two_channels_apart() {
    let sound = decode(TWO_TONES);

    has_tones(&side(&sound, 0), &[(440.0, 0.4), (1000.0, 0.0)]);
    has_tones(&side(&sound, 1), &[(440.0, 0.0), (1000.0, 0.3)]);
}

#[test]
fn a_damaged_frame_is_as_long_and_silent() {
    let mut damaged = SIX_TONES.to_vec();
    damaged[2 * SIZE + 300] ^= 0x10;

    let sound = decode(&damaged);

    assert_eq!(sound.len(), decode(SIX_TONES).len());
    let lost = &sound[2 * 2 * LASTS..][..2 * LASTS];
    assert!(lost.iter().all(|sample| *sample == 0.0));
    assert!(sound[3 * 2 * LASTS..].iter().any(|sample| *sample != 0.0));
}

#[test]
fn a_frame_that_is_cut_short_is_silent_too() {
    let sound = decode(&SIX_TONES[..SIZE + 500]);

    assert_eq!(sound.len(), 2 * 2 * LASTS);
    assert!(sound[2 * LASTS..].iter().all(|sample| *sample == 0.0));
}

#[test]
fn what_is_no_frame_is_passed_over() {
    const FALSE_BEGINNING: [u8; 9] = [0x0B, 0x77, 0, 0, 0x1E, 0x40, 0xE1, 7, 7];
    let between = [&SIX_TONES[..SIZE], &FALSE_BEGINNING, &SIX_TONES[SIZE..]].concat();

    assert_eq!(decode(&between), decode(SIX_TONES));
    assert_eq!(decode(&[7; 5000]), []);
}

#[test]
fn channels_that_go_with_others_are_left_out() {
    let more = testing::dependent(256, 0b10);
    let with_more = [TWO_TONES, &more].concat();

    assert_eq!(decode(&with_more), decode(TWO_TONES));
}

#[test]
fn a_frame_is_silent_from_the_first_block_that_cannot_be_read() {
    const LINES: usize = 256;
    let head = [
        (0, 5),
        (127, 11),
        (0, 2),
        (3, 2),
        (1, 3),
        (0, 1),
        (16, 5),
        (0, 9),
    ];
    let first = [vec![(0, 2), (0, 6)], loudest(73), vec![(0, 1)]].concat();
    let made_of_nothing = vec![(0, 1), (0b11, 2), (0, 2), (7, 3), (0, 3), (0, 1)];
    let told = [head.to_vec(), plan(0, 0), first, made_of_nothing].concat();
    let whole = [vec![0x0B, 0x77], checked(testing::frame(&told, 252))].concat();

    let sound = decode(&whole);

    let (first, rest) = sound.split_at(2 * LINES);
    assert!(first.iter().any(|sample| *sample != 0.0));
    assert_eq!(rest, [0.0; 5 * 2 * LINES]);
}
