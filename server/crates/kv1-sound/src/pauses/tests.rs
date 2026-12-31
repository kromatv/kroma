use std::f32::consts::TAU;

use super::*;

const SLOT: usize = 640;

fn heard(parts: &[(usize, f32)]) -> Pauses {
    let samples = parts.iter().flat_map(|(slots, loud)| {
        (0..slots * SLOT).map(move |at| if at % 2 == 0 { *loud } else { -loud })
    });
    Pauses::of(&samples.collect::<Vec<f32>>(), SLOT)
}

#[test]
fn a_pause_between_two_sentences_is_calm_and_a_sentence_is_not() {
    let pauses = heard(&[(20, 0.25), (6, 0.001), (20, 0.25)]);

    let calm = [2..8, 20..26, 40..60].map(|slots| pauses.calm(slots));

    assert_eq!(calm, [0.0, 1.0, 0.0]);
}

#[test]
fn a_moment_is_as_calm_as_it_is_quiet_and_the_last_one_too() {
    let half_as_calm = heard(&[(20, 0.25), (5, 0.25 / 2.818), (20, 0.25)]);
    let last = Pauses::of(&[0.25, -0.25].repeat(10 * SLOT + SLOT / 20), SLOT);

    assert!((half_as_calm.calm(21..24) - 0.5).abs() < 0.01);
    assert!(last.calm(20..21) < 0.05);
}

#[test]
fn a_pause_someone_speaks_in_for_a_moment_is_not_calm() {
    let pauses = heard(&[(20, 0.25), (3, 0.001), (1, 0.25), (3, 0.001), (20, 0.25)]);

    assert!(pauses.calm(20..27) < 0.01);
}

#[test]
fn music_that_never_stops_is_as_calm_anywhere_and_so_is_no_sound_at_all() {
    let music = heard(&[(100, 0.25)]);
    let nothing = [Pauses::of(&[], SLOT), heard(&[(100, 0.0)])];

    assert!((0..95).all(|at| music.calm(at..at + 5) < 0.01));
    assert_eq!(nothing.map(|pauses| pauses.calm(3..9)), [0.0; 2]);
}

#[test]
fn a_rumble_no_voice_makes_hides_no_pause() {
    let rumble = |at: usize| (at as f32 / SLOT as f32 * TAU).sin();
    let spoken = |at: usize| if at % 2 == 0 { 0.2 } else { -0.2 };
    let samples = (0..40 * SLOT).map(|at| match at / SLOT {
        15..25 => 0.4 * rumble(at),
        _ => 0.4 * rumble(at) + spoken(at),
    });

    let pauses = Pauses::of(&samples.collect::<Vec<f32>>(), SLOT);

    assert!(pauses.calm(16..24) > 0.9);
}
