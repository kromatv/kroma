use std::f32::consts::PI;

use super::*;
use crate::check::is_intact;
use crate::dolby::{Decoder, Stream};
use crate::reader::Reader;

const FRAME: usize = 2560;
const FIRST_PART: usize = 1600;
const LOUD: f32 = 8000.0;
const HERTZ: [f32; CHANNELS] = [440.0, 3000.0, 1000.0, 700.0, 5000.0, 60.0];

type All = [f32; CHANNELS];

fn silence(_: usize) -> All {
    [0.0; CHANNELS]
}

fn tones(at: usize) -> All {
    HERTZ.map(|hertz| LOUD * (2.0 * PI * hertz * at as f32 / 48_000.0).sin())
}

// Something that no two samples of have in common, from -1 to 1.
fn hiss(at: usize) -> f32 {
    let mixed = (at as u32)
        .wrapping_mul(0x9E37_79B9)
        .rotate_left(13)
        .wrapping_mul(0x85EB_CA6B);
    (mixed >> 16) as f32 / 32_768.0 - 1.0
}

fn loudest(at: usize) -> All {
    std::array::from_fn(|speaker| 32_767.0 * hiss(CHANNELS * at + speaker))
}

fn sound(frame: usize, of: impl Fn(usize) -> All) -> Vec<f32> {
    let samples = frame * SAMPLES..(frame + 1) * SAMPLES;
    samples.flat_map(of).collect()
}

fn coded(frames: usize, of: impl Fn(usize) -> All) -> Vec<Vec<u8>> {
    let mut encoder = Encoder::new(None);
    let frames = 0..frames;
    frames
        .map(|at| encoder.frame(&sound(at, &of)).to_vec())
        .collect()
}

fn heard(frames: &[Vec<u8>]) -> Vec<f32> {
    let mut decoder = Decoder::<CHANNELS>::new();
    let mut sound = Vec::new();
    for frame in frames {
        decoder.read(frame, &mut sound);
    }
    sound
}

fn is_whole(frame: &[u8]) -> bool {
    frame.len() == FRAME && is_intact(&frame[2..FIRST_PART]) && is_intact(&frame[2..])
}

#[test]
fn a_frame_says_what_it_holds_and_that_nothing_of_it_is_damaged() {
    let frames = coded(3, tones);

    assert!(frames.iter().all(|frame| is_whole(frame)));
    let stream = Stream::of(&frames[2]).expect("a frame of Dolby");
    assert_eq!((stream.rate(), stream.lasting()), (48_000, SAMPLES as u32));
    assert_eq!(stream.dac3(), CONFIG);
}

#[test]
fn every_speaker_is_given_its_own_sound_a_block_later() {
    const SETTLED: usize = SAMPLES;
    let frames = coded(6, tones);

    let heard = heard(&frames);

    for speaker in 0..CHANNELS {
        let (mut whole, mut changed) = (0.0, 0.0);
        for at in SETTLED..5 * SAMPLES {
            let expected = tones(at)[speaker];
            let given = heard[(at + DELAY as usize) * CHANNELS + speaker];
            whole += expected * expected;
            changed += (given - expected) * (given - expected);
        }
        let kept = 10.0 * (whole / changed).log10();
        assert!(kept > 45.0, "speaker {speaker}: {kept} dB");
    }
}

#[test]
fn silence_stays_silent() {
    let frames = coded(3, silence);

    let heard = heard(&frames);

    assert!(frames.iter().all(|frame| is_whole(frame)));
    assert_eq!(heard.len(), 3 * SAMPLES * CHANNELS);
    assert!(heard.iter().all(|sample| sample.abs() < 0.5));
}

#[test]
fn the_loudest_noise_on_every_speaker_still_fits() {
    let frames = coded(4, loudest);

    assert!(frames.iter().all(|frame| is_whole(frame)));
    let heard = heard(&frames);
    let after = &heard[SAMPLES * CHANNELS..];
    let power = after.iter().map(|sample| sample * sample).sum::<f32>() / after.len() as f32;
    assert!(
        (12_000.0..20_000.0).contains(&power.sqrt()),
        "{}",
        power.sqrt()
    );
}

#[test]
fn a_bang_in_the_first_blocks_fits_in_the_first_part_of_its_frame() {
    const BANG: std::ops::Range<usize> = SAMPLES..SAMPLES + LINES;
    let bang = |at: usize| match BANG.contains(&at) {
        true => loudest(at),
        false => silence(at),
    };

    let frames = coded(3, bang);

    assert!(frames.iter().all(|frame| is_whole(frame)));
    let heard = heard(&frames);
    let at = (BANG.start + DELAY as usize) * CHANNELS;
    let loudest = |sound: &[f32]| sound.iter().fold(0.0f32, |held, one| held.max(one.abs()));
    assert!(loudest(&heard[at..at + LINES * CHANNELS]) > 20_000.0);
    assert!(loudest(&heard[at + 2 * LINES * CHANNELS..]) < 1.0);
}

#[test]
fn sound_that_holds_still_is_told_once_and_sound_that_changes_again() {
    const CHANGES: usize = SAMPLES + 3 * LINES;
    let mut still = Encoder::new(None);
    let mut changing = Encoder::new(None);
    let changed =
        |at: usize| tones(at).map(|sample| sample * if at < CHANGES { 0.001 } else { 1.0 });

    for frame in 0..2 {
        still.frame(&sound(frame, tones));
        changing.frame(&sound(frame, changed));
    }

    let told = |encoder: &Encoder| {
        let voice = &encoder.voices[1];
        voice
            .strategies
            .iter()
            .filter(|strategy| **strategy != 0)
            .count()
    };
    assert_eq!(told(&still), 1);
    assert!(told(&changing) > 1);
}

#[test]
fn no_line_is_told_to_be_quieter_than_it_is_nor_far_from_the_next() {
    let mut encoder = Encoder::new(None);

    for frame in 0..3 {
        encoder.frame(&sound(frame, |at| {
            tones(at).map(|sample| sample + 200.0 * hiss(at))
        }));
    }

    for voice in &encoder.voices {
        let runs = voice.runs();
        for (block, first) in runs.into_iter().enumerate() {
            let told = &voice.exponents[first][..voice.end];
            let halved = voice.lines[block].iter().zip(told);
            assert!(halved.clone().all(|(line, times)| {
                line.abs() * f32::from(2u8).powi(i32::from(*times)) < 1.0
            }));
            assert!(told[0] <= 15);
            assert!(told.windows(2).all(|two| two[0].abs_diff(two[1]) <= 2));
        }
    }
}

#[test]
fn a_frame_is_as_fine_as_it_can_be_wherever_the_search_begins() {
    let fineness = |begun: u32| {
        let mut encoder = Encoder::new(None);
        encoder.depths.begin_at(begun);
        let sound = sound(1, |at| tones(at).map(|sample| sample + 200.0 * hiss(at)));
        encoder.frame(&sound).to_vec()
    };

    let frames = [0, 100, 240, 700, 1023].map(fineness);

    assert!(frames.iter().all(|frame| *frame == frames[0]));
}

#[test]
fn a_receiver_is_told_how_loud_speech_is() {
    let told = |speech| {
        let mut encoder = Encoder::new(speech);
        let frame = encoder.frame(&sound(0, tones));
        frame[7] >> 3
    };

    assert_eq!(
        [None, Some(-27.4), Some(-18.5), Some(-70.0), Some(3.0)].map(told),
        [31, 27, 19, 31, 10]
    );
}
