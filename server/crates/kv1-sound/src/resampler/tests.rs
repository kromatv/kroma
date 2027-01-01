use super::*;

const SPEECH: u32 = 16_000;

fn tone(hertz: f64, (rate, samples): (u32, usize)) -> Vec<f32> {
    let turn = 2.0 * PI * hertz / f64::from(rate);
    (0..samples)
        .map(|at| (at as f64 * turn).sin() as f32)
        .collect()
}

fn resampled(sound: &[f32], (from, to): (u32, u32), a_time: usize) -> Vec<f32> {
    let mut resampler = Resampler::new(from, to);
    let mut made = Vec::new();
    for sound in sound.chunks(a_time) {
        resampler.add(sound, &mut made);
    }
    resampler.finish(&mut made);
    made
}

fn furthest(one: &[f32], other: &[f32]) -> f32 {
    let apart = one
        .iter()
        .zip(other)
        .map(|(one, other)| (one - other).abs());
    apart.fold(0.0, f32::max)
}

#[test]
fn a_tone_is_the_same_tone_in_as_many_samples_as_are_asked_for() {
    for (from, to) in [
        (48_000, SPEECH),
        (44_100, SPEECH),
        (24_000, SPEECH),
        (SPEECH, 48_000),
    ] {
        let sound = tone(1_000.0, (from, from as usize / 2));

        let made = resampled(&sound, (from, to), 1_536);

        let wanted = tone(1_000.0, (to, to as usize / 2));
        assert_eq!(made.len(), wanted.len(), "{from} to {to}");
        let inside = 200..made.len() - 200;
        let apart = furthest(&made[inside.clone()], &wanted[inside]);
        assert!(apart < 0.001, "{from} to {to}: {apart}");
    }
}

#[test]
fn a_note_too_high_for_the_samples_there_are_is_taken_out() {
    let sound = tone(10_000.0, (48_000, 24_000));

    let made = resampled(&sound, (48_000, SPEECH), 1_024);

    let inside = &made[200..made.len() - 200];
    assert!(inside.iter().all(|sample| sample.abs() < 0.001));
}

#[test]
fn as_many_samples_as_there_were_are_the_same_ones() {
    let sound = tone(5_000.0, (SPEECH, 1_000));

    let made = resampled(&sound, (SPEECH, SPEECH), 77);

    assert_eq!(made.len(), sound.len());
    assert!(furthest(&made, &sound) < 1e-6);
}

#[test]
fn how_the_sound_is_cut_changes_nothing() {
    let sound = tone(440.0, (44_100, 10_000));

    let whole = resampled(&sound, (44_100, SPEECH), sound.len());

    for a_time in [1, 7, 1_024] {
        assert_eq!(resampled(&sound, (44_100, SPEECH), a_time), whole);
    }
}

#[test]
fn no_sound_makes_none() {
    assert!(resampled(&[], (48_000, SPEECH), 1).is_empty());
}
