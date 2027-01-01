use std::f64::consts::PI as TURN;

use super::*;
use crate::aac::decoder::ruler::Ruler;
use crate::bits::Bits;
use crate::bits::testing::written;

fn shape(window: Window, is_kaiser: bool) -> Shape {
    let bands: &[(u32, u32)] = match window {
        Window::Short => &[(0, 4), (0, 7)],
        _ => &[(0, 6), (0, 1)],
    };
    let head = [(0, 1), (window as u32, 2), (is_kaiser.into(), 1)];
    let told = written(&[&head, bands].concat());
    Shape::read(&mut Bits::at(&told, 0), Ruler::of(48_000, false)).expect("a shape")
}

fn sound(at: usize) -> f32 {
    ((at * 7919) % 1000) as f32 - 500.0
}

// The lines of the samples from `from` on, cut by the slopes that are given.
fn lines((from, count): (usize, usize), [rising, falling]: [&[f32]; 2]) -> Vec<f32> {
    let gain = |at: usize| {
        if at < count {
            rising[at]
        } else {
            falling[2 * count - 1 - at]
        }
    };
    let cut: Vec<f64> = (0..2 * count)
        .map(|at| f64::from(sound(from + at) * gain(at)))
        .collect();
    let first = (count as f64 + 1.0) / 2.0;
    let line = |line: usize| {
        let wave =
            |at: usize| (TURN / count as f64 * (at as f64 + first) * (line as f64 + 0.5)).cos();
        2.0 * cut
            .iter()
            .enumerate()
            .map(|(at, sample)| sample * wave(at))
            .sum::<f64>()
    };
    (0..count).map(|at| line(at) as f32).collect()
}

// A long slope with a short one in its middle.
fn steep(slope: &[f32]) -> Vec<f32> {
    [&[0.0; 448][..], slope, &[1.0; 448]].concat()
}

fn is_the_sound(heard: &[f32], from: usize) -> bool {
    heard
        .iter()
        .enumerate()
        .all(|(at, sample)| (sample - sound(from + at)).abs() < 0.1)
}

#[test]
fn what_was_cut_by_any_slope_is_heard_again_whole() {
    let mut overlap = Overlap::new();
    let [sine, kaiser] = [false, true].map(|is_kaiser| overlap.slope(is_kaiser, false).to_vec());
    let [softer, short] = [false, true].map(|is_kaiser| overlap.slope(is_kaiser, true).to_vec());
    let blocks = (0..8).flat_map(|block| {
        let rising = if block == 0 { &softer } else { &short };
        lines((2 * LINES + 448 + block * SHORT, SHORT), [rising, &short])
    });
    let frames = [
        (shape(Window::Long, false), lines((0, LINES), [&sine; 2])),
        (
            shape(Window::Start, false),
            lines((LINES, LINES), [&sine, &steep(&softer)]),
        ),
        (shape(Window::Short, true), blocks.collect()),
        (
            shape(Window::Stop, true),
            lines((3 * LINES, LINES), [&steep(&short), &kaiser]),
        ),
        (
            shape(Window::Long, false),
            lines((4 * LINES, LINES), [&kaiser, &sine]),
        ),
    ];
    let mut before = Before::default();

    let heard = frames.map(|(shape, lines)| overlap.heard((&shape, &lines), &mut before));

    assert!(!is_the_sound(&heard[0], 0));
    for (at, heard) in heard.iter().enumerate().skip(1) {
        assert!(is_the_sound(heard, at * LINES), "frame {at}");
    }
}

#[test]
fn a_kaiser_slope_is_the_one_of_the_standard() {
    let long = kaiser(LINES, 4.0);
    let short = kaiser(SHORT, 6.0);

    assert!((long[0] - 0.000_292_562).abs() < 1e-7, "{}", long[0]);
    assert!((short[0] - 0.000_043_796).abs() < 1e-7, "{}", short[0]);
    let whole = |at: usize| long[at].powi(2) + long[LINES - 1 - at].powi(2);
    assert!((0..LINES).all(|at| (whole(at) - 1.0).abs() < 1e-5));
}
