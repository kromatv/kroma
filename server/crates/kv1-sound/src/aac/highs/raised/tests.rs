use super::*;
use crate::aac::highs::bands::Bands;
use crate::aac::highs::head::Head;
use crate::aac::highs::slot::SLOTS;
use crate::aac::highs::testing::HEAD;
use crate::bits::Bits;
use crate::bits::testing::written;

/// The band that the low notes of these tests are in, and the one made from it.
const LOW: usize = 6;
const HIGH: usize = 18;

// What is made in `HIGH` from `low` notes, and those that it is made from.
fn raised(low: impl Fn(usize) -> (f32, f32), calm: &Calm) -> [Vec<(f32, f32)>; 2] {
    let head = Head::read(&mut Bits::at(&written(&HEAD), 0));
    let bands = Bands::of(&head, 48_000).expect("bands");
    let mut slots = vec![Slot::SILENT; SLOTS + 8];
    for (at, slot) in slots.iter_mut().enumerate() {
        (slot.re[LOW], slot.im[LOW]) = low(at);
    }
    let mut high = vec![Slot::SILENT; SLOTS];
    raise(&slots, (&bands, calm), (0..SLOTS, &mut high));
    let high = high.iter().map(|slot| (slot.re[HIGH], slot.im[HIGH]));
    [high.collect(), (LATER..).map(low).take(SLOTS).collect()]
}

fn tone(at: usize) -> (f32, f32) {
    let (im, re) = (0.9 * at as f32).sin_cos();
    (re, im)
}

// Nothing at first, then each so many times the one before.
fn growing(times: f32) -> impl Fn(usize) -> (f32, f32) {
    const FROM: usize = 30;
    move |at| {
        let grown = at.checked_sub(FROM).map(|nth| times.powi(nth as i32));
        (grown.unwrap_or(0.0), 0.0)
    }
}

fn calm(told: u8) -> Calm {
    let mut calm = Calm::default();
    calm.follow(&[told]);
    calm
}

fn power(notes: &[(f32, f32)]) -> f32 {
    notes.iter().map(|note| size(*note)).sum()
}

#[test]
fn low_notes_are_copied_where_nothing_is_to_be_calm() {
    let [high, low] = raised(tone, &calm(0));

    assert_eq!(high, low);
}

#[test]
fn a_steady_tone_is_taken_out_as_much_as_is_told() {
    let left = [1, 2, 3].map(|told| {
        let [high, low] = raised(tone, &calm(told));
        power(&high) / power(&low)
    });

    assert!(left.is_sorted_by(|less, more| less > more), "{left:?}");
    assert!(left[0] < 0.5 && left[2] < 0.05, "{left:?}");
}

#[test]
fn a_sound_that_grows_too_fast_is_left_as_it_is() {
    let [high, low] = raised(growing(1.5), &calm(3));
    let [fast, fast_low] = raised(growing(4.5), &calm(3));

    assert!(power(&high) < 0.5 * power(&low));
    assert_eq!(fast, fast_low);
}

#[test]
fn silence_stays_silent() {
    let [high, _] = raised(|_| (0.0, 0.0), &calm(3));

    assert_eq!(high, [(0.0, 0.0); SLOTS]);
}

#[test]
fn how_calm_it_is_moves_towards_what_is_told() {
    let mut calm = Calm::default();

    let amounts = [1, 1, 0, 0, 0, 0, 2, 3, 3].map(|told| {
        calm.follow(&[told]);
        calm.amounts[0]
    });

    let expected = [
        0.543_75, 0.730_664, 0.632_666, 0.158_167, 0.039_542, 0.0, 0.815_625, 0.964_590, 0.978_555,
    ];
    for (amount, expected) in amounts.into_iter().zip(expected) {
        assert!((amount - expected).abs() < 1e-5, "{amount}, not {expected}");
    }
    assert_eq!(calm.amounts[1..], [0.0; MOST_NOISE - 1]);
}
