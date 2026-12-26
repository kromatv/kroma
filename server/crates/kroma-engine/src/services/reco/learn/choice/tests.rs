use super::*;
use crate::services::reco::learn::{Reading, Signal, SIGNALS};

type Choice = super::Choice<{ SIGNALS.len() }>;

const FRESH: usize = Signal::Fresh as usize;
const SEASON: usize = Signal::Season as usize;
const NOTHING: Reading = [0.0; SIGNALS.len()];

fn reading(told: &[(usize, f32)]) -> Reading {
    let mut reading = NOTHING;
    for (k, value) in told {
        reading[*k] = *value;
    }
    reading
}

fn draw(seed: &mut u64) -> f64 {
    *seed ^= *seed << 13;
    *seed ^= *seed >> 7;
    *seed ^= *seed << 17;
    (*seed >> 11) as f64 / (1u64 << 53) as f64
}

fn drawn(seed: &mut u64, truth: &Reading) -> Choice {
    let readings: Vec<Reading> = (0..20)
        .map(|_| {
            let told = [FRESH, SEASON].map(|k| (k, draw(seed) as f32));
            reading(&told)
        })
        .collect();
    let pull = |reading: &Reading| (dot(&wide(truth), reading)).exp();
    let mut left = draw(seed) * readings.iter().map(pull).sum::<f64>();
    let taken = readings.iter().position(|reading| {
        left -= pull(reading);
        left <= 0.0
    });
    Choice::new("ana", (&readings, taken.unwrap()), 0)
}

fn fitted(choices: &[Choice], start: &Reading, hold: f64) -> Reading {
    fit(
        &choices.iter().collect::<Vec<_>>(),
        &Start {
            weights: start,
            hold,
        },
    )
}

#[test]
fn the_weights_behind_a_thousand_choices_are_found_again() {
    let truth = reading(&[(FRESH, 3.0), (SEASON, -2.0)]);
    let mut seed = 7;
    let choices: Vec<Choice> = (0..1000).map(|_| drawn(&mut seed, &truth)).collect();

    let found = fitted(&choices, &NOTHING, 0.1);

    assert!((found[FRESH] - 3.0).abs() < 0.3, "{found:?}");
    assert!((found[SEASON] + 2.0).abs() < 0.3, "{found:?}");
}

#[test]
fn the_firmer_the_start_is_held_the_less_the_same_choices_move_it() {
    let one = [reading(&[(FRESH, 1.0)]), NOTHING, NOTHING];
    let choices: Vec<Choice> = (0..5).map(|_| Choice::new("ana", (&one, 0), 0)).collect();

    let [loose, firm] = [1.0, 100.0].map(|hold| fitted(&choices, &NOTHING, hold)[FRESH]);

    assert!(loose > firm && firm > 0.0, "{loose} {firm}");
}

#[test]
fn what_no_choice_tells_apart_stays_where_it_started() {
    let start = reading(&[(FRESH, 1.0), (SEASON, 0.7)]);
    let alike = [
        reading(&[(FRESH, 1.0), (SEASON, 0.5)]),
        reading(&[(SEASON, 0.5)]),
    ];

    let taught = fitted(&[Choice::new("ana", (&alike, 1), 0)], &start, 1.0);
    let untaught = fitted(&[], &start, 1.0);

    assert!(taught[FRESH] < 1.0);
    assert!((taught[SEASON] - 0.7).abs() < 1e-6);
    assert_eq!(untaught, start);
}

#[test]
fn a_choice_keeps_the_title_taken_and_few_enough_of_the_others() {
    let readings: Vec<Reading> = (0..1000).map(|n| reading(&[(FRESH, n as f32)])).collect();

    let choice = Choice::new("ana", (&readings, 8), 2);

    let kept: Vec<f32> = choice.readings().map(|reading| reading[FRESH]).collect();
    assert_eq!(kept[..4], [8.0, 2.0, 6.0, 11.0]);
    assert_eq!(kept.len(), 251);
}

#[test]
fn the_surest_choice_is_the_likeliest() {
    let two = [reading(&[(FRESH, 1.0)]), NOTHING];
    let (right, wrong) = (
        Choice::new("a", (&two, 0), 0),
        Choice::new("a", (&two, 1), 0),
    );
    let weights = reading(&[(FRESH, 1.0)]);

    let [right, wrong] = [&right, &wrong].map(|choice| likelihood(&[choice], &weights));

    let share = 1f64.exp() / (1f64.exp() + 1.0);
    assert!((right - share.ln()).abs() < 1e-6);
    assert!((wrong - (1.0 - share).ln()).abs() < 1e-6);
}

#[test]
fn a_signal_spreads_as_far_as_its_values_differ_inside_a_choice() {
    let far = [reading(&[(FRESH, 1.0)]), reading(&[(FRESH, -1.0)])];
    let near = [NOTHING, NOTHING];

    let spread = spread(&[
        &Choice::new("a", (&far, 0), 0),
        &Choice::new("a", (&near, 0), 0),
    ]);

    assert!((spread[FRESH] - 0.5f64.sqrt()).abs() < 1e-9);
    assert_eq!(spread[SEASON], 0.0);
}

#[test]
fn a_start_far_from_the_choices_is_left_for_where_they_and_the_hold_balance() {
    let two = [reading(&[(FRESH, 1.0)]), NOTHING];
    let start = reading(&[(FRESH, -3.0)]);

    let found = f64::from(fitted(&[Choice::new("ana", (&two, 0), 0)], &start, 0.4)[FRESH]);

    let missed = 1.0 / (1.0 + found.exp());
    let held = 0.4 * 0.25 * (found + 3.0);
    assert!((missed - held).abs() < 1e-3, "{found}: {missed} {held}");
}
