use std::f64::consts::PI;

use super::*;

const WINDOWS: [Window; 3] = [Window::Long, Window::Start, Window::Stop];

fn sound() -> Vec<f32> {
    (0..2 * LINES)
        .map(|at| ((at * 7919) % 1000) as f32 - 500.0)
        .collect()
}

fn slope(at: usize, count: usize) -> f64 {
    (PI * (at as f64 + 0.5) / (2 * count) as f64).sin()
}

// How loud sample `at` of a half goes in, one that has a short slope in its
// middle or a long one all along.
fn rising(at: usize, is_short: bool) -> f64 {
    match (is_short, at) {
        (false, _) => slope(at, LINES),
        (true, ..FIRST_SHORT) => 0.0,
        (true, _) if at < FIRST_SHORT + SHORT => slope(at - FIRST_SHORT, SHORT),
        (true, _) => 1.0,
    }
}

// The transform as the standard writes it.
fn by_definition(cut: &[f64], line: usize) -> f64 {
    let count = cut.len() as f64;
    let first = (count / 2.0 + 1.0) / 2.0;
    let wave = |at: usize| (2.0 * PI / count * (at as f64 + first) * (line as f64 + 0.5)).cos();
    2.0 * cut
        .iter()
        .enumerate()
        .map(|(at, sample)| sample * wave(at))
        .sum::<f64>()
}

#[test]
fn a_long_block_is_cut_by_the_slopes_of_its_window_and_turned() {
    let sound = sound();
    for window in WINDOWS {
        let mut lines = vec![0.0; LINES];

        Spectrum::new().of(window, &sound, &mut lines);

        let gain = |at: usize| match at {
            ..LINES => rising(at, window == Window::Stop),
            _ => rising(2 * LINES - 1 - at, window == Window::Start),
        };
        let cut: Vec<f64> = sound
            .iter()
            .enumerate()
            .map(|(at, sample)| f64::from(*sample) * gain(at))
            .collect();
        for line in (0..LINES).step_by(37) {
            let expected = by_definition(&cut, line);
            assert!(
                (f64::from(lines[line]) - expected).abs() < 0.5,
                "{window:?} {line}"
            );
        }
    }
}

#[test]
fn eight_short_blocks_are_cut_out_of_the_middle() {
    let sound = sound();
    let mut lines = vec![0.0; LINES];

    Spectrum::new().of(Window::Short, &sound, &mut lines);

    for (block, lines) in lines.chunks(SHORT).enumerate() {
        let samples = &sound[448 + block * SHORT..][..2 * SHORT];
        let gain = |at: usize| slope(at.min(2 * SHORT - 1 - at), SHORT);
        let cut: Vec<f64> = samples
            .iter()
            .enumerate()
            .map(|(at, sample)| f64::from(*sample) * gain(at))
            .collect();
        for (line, value) in lines.iter().enumerate().step_by(9) {
            let expected = by_definition(&cut, line);
            assert!(
                (f64::from(*value) - expected).abs() < 0.1,
                "block {block} line {line}"
            );
        }
    }
}
