use super::super::layout::usual;
use super::super::{Decoder, Encoder, LINES, Stream};
use super::{Bands, LOW, PAIR, Part, Spectrum, Window, Writer};
use crate::form::Form;
use crate::reader::Reader;
use crate::room::CINEMA;

const RATE: u32 = 48_000;
const LOUD: f32 = 6000.0;
const SECOND: usize = 48;
/// What each speaker plays, in the order they are in: a tone of its own.
const TONES: [f32; CINEMA] = [330.0, 440.0, 560.0, 700.0, 880.0, 60.0];

fn tone(hertz: f32, at: usize) -> f32 {
    LOUD * (2.0 * std::f32::consts::PI * hertz * at as f32 / RATE as f32).sin()
}

// What is heard of `frames` frames of `sound`, by the time it went in.
fn heard(frames: usize, sound: impl Fn(usize) -> [f32; CINEMA]) -> Vec<[f32; CINEMA]> {
    let stream = Stream::of(&Form::Room.config(RATE)).expect("a stream");
    let mut decoder = Decoder::<CINEMA>::new(&stream);
    let mut encoder = Encoder::new(RATE, CINEMA, 448.0);
    let mut heard = Vec::new();
    for frame in 0..frames {
        let samples: Vec<f32> = (frame * LINES..(frame + 1) * LINES)
            .flat_map(&sound)
            .collect();
        decoder.read(encoder.frame(&samples), &mut heard);
    }
    let (heard, _) = heard.as_chunks();
    heard[2 * LINES..].to_vec()
}

// How loud a tone of `hertz` is on a speaker, in the middle of what is heard.
fn loud(heard: &[[f32; CINEMA]], speaker: usize, hertz: f32) -> f32 {
    const LASTING: usize = 24_000;
    let samples = heard.iter().skip(4 * LINES).take(LASTING).enumerate();
    let (one, other) = samples.fold((0.0, 0.0), |(one, other), (at, all)| {
        let turn = 2.0 * std::f32::consts::PI * hertz * at as f32 / RATE as f32;
        (
            one + all[speaker] * turn.sin(),
            other + all[speaker] * turn.cos(),
        )
    });
    f32::hypot(one, other) * 2.0 / LASTING as f32
}

#[test]
fn each_speaker_of_a_room_plays_its_own_channel() {
    let heard = heard(SECOND, |at| TONES.map(|hertz| tone(hertz, at)));

    for (speaker, own) in TONES.into_iter().enumerate() {
        for (place, hertz) in TONES.into_iter().enumerate() {
            let loud = loud(&heard, speaker, hertz) / LOUD;
            let wanted = if place == speaker { 1.0 } else { 0.0 };
            assert!((loud - wanted).abs() < 0.02, "{own}, {hertz} Hz: {loud}");
        }
    }
}

#[test]
fn what_is_heard_is_there_when_it_went_in() {
    let heard = heard(SECOND, |at| TONES.map(|hertz| tone(hertz, at)));

    let middle = 4 * LINES..30 * LINES;
    for (speaker, hertz) in TONES.into_iter().enumerate() {
        let apart = middle
            .clone()
            .map(|at| heard[at][speaker] - tone(hertz, at));
        let changed = apart.map(|apart| apart * apart).sum::<f32>() / middle.len() as f32;
        let kept = 10.0 * (LOUD * LOUD / 2.0 / changed).log10();
        assert!(kept > 18.0, "{hertz} Hz: {kept}");
    }
}

#[test]
fn the_speaker_for_the_bass_plays_nothing_but_bass() {
    let heard = heard(SECOND, |at| {
        let mut all = [0.0; CINEMA];
        all[CINEMA - 1] = tone(60.0, at) + tone(1000.0, at);
        all
    });

    assert!((loud(&heard, CINEMA - 1, 60.0) / LOUD - 1.0).abs() < 0.02);
    assert!(loud(&heard, CINEMA - 1, 1000.0) < 1.0);
    let others = heard.iter().flat_map(|all| &all[..CINEMA - 1]);
    assert!(others.into_iter().all(|sample| sample.abs() < 0.01));
}

#[test]
fn a_sound_that_begins_at_once_in_one_place_is_not_heard_before_there() {
    const BEGINS: usize = 20 * LINES + 700;
    const BEFORE: usize = 300;
    let heard = heard(SECOND, |at| {
        let middle = if at < BEGINS { 0.0 } else { tone(5000.0, at) };
        [tone(440.0, at), middle, 0.0, 0.0, 0.0, 0.0]
    });

    let before = &heard[BEGINS - LINES..BEGINS - BEFORE];
    assert!(before.iter().all(|all| all[1].abs() < 1.0));
    let after = &heard[BEGINS..BEGINS + LINES];
    assert!(after.iter().any(|all| all[1].abs() > LOUD / 2.0));
    assert!((loud(&heard, 0, 440.0) / LOUD - 1.0).abs() < 0.02);
}

#[test]
fn the_bass_ends_at_its_twelfth_line() {
    let bands = Bands::bass(RATE as f32);

    assert_eq!(bands.spans.last().map(|span| span.end), Some(12));
}

#[test]
fn a_part_says_which_one_of_its_kind_it_is_and_how_full_each_of_its_channels_is() {
    let around = usual(CINEMA)
        .iter()
        .find(|one| (one.kind, one.nth) == (PAIR, 1));
    let mut part = Part::new(around.expect("a pair"), &[0, 1], RATE as f32);
    let samples: Vec<f32> = (0..2 * LINES).map(|at| tone(440.0, at)).collect();
    let mut out = Writer::default();

    part.hear(&samples, 2, &mut Spectrum::new());
    let fullest = part.write(&mut out, 1.0);

    assert_eq!(fullest, out.bits().div_ceil(2));
    out.close();
    assert_eq!(out.bytes()[0] >> 1, (PAIR << 4 | 1) as u8);
}

#[test]
fn a_blow_in_the_bass_stays_in_a_long_block() {
    let bass = usual(CINEMA).iter().find(|one| one.kind == LOW);
    let mut part = Part::new(bass.expect("the bass"), &[0], RATE as f32);
    let mut spectrum = Spectrum::new();
    let silence = [0.0; LINES];
    let blow: Vec<f32> = (0..LINES).map(|at| tone(5000.0, at)).collect();

    for samples in [&silence[..], &blow, &silence] {
        part.hear(samples, 1, &mut spectrum);

        assert!(part.window == Window::Long);
    }
}
