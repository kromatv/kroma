use std::f32::consts::PI;

use super::window::Window;
use super::{LINES, SHORT};
use crate::transform::Cosine;

// Where the first short block begins among the samples of a frame.
pub(super) const FIRST_SHORT: usize = (LINES - SHORT) / 2;

/// Turns the samples of a frame into its lines.
pub(super) struct Spectrum {
    long: Cosine,
    short: Cosine,
    long_slope: Vec<f32>,
    short_slope: Vec<f32>,
}

impl Spectrum {
    pub(super) fn new() -> Self {
        Self {
            long: Cosine::new(LINES),
            short: Cosine::new(SHORT),
            long_slope: slope(LINES),
            short_slope: slope(SHORT),
        }
    }

    /// The lines of `samples`, of which there are twice as many as of `lines`.
    pub(super) fn of(&mut self, window: Window, samples: &[f32], lines: &mut [f32]) {
        if window == Window::Short {
            return self.short_blocks(samples, lines);
        }
        let opening = if window == Window::Stop {
            &self.short_slope
        } else {
            &self.long_slope
        };
        let closing = if window == Window::Start {
            &self.short_slope
        } else {
            &self.long_slope
        };
        let mut cut = [0f32; 2 * LINES];
        cut.copy_from_slice(samples);
        open(&mut cut[..LINES], opening);
        close(&mut cut[LINES..], closing);
        let mut folded = [0f32; LINES];
        fold(&cut, &mut folded);
        self.long.turn(&folded, lines);
    }

    fn short_blocks(&mut self, samples: &[f32], lines: &mut [f32]) {
        for (block, lines) in lines.as_chunks_mut::<SHORT>().0.iter_mut().enumerate() {
            let mut cut = [0f32; 2 * SHORT];
            cut.copy_from_slice(&samples[FIRST_SHORT + block * SHORT..][..2 * SHORT]);
            open(&mut cut[..SHORT], &self.short_slope);
            close(&mut cut[SHORT..], &self.short_slope);
            let mut folded = [0f32; SHORT];
            fold(&cut, &mut folded);
            self.short.turn(&folded, lines);
        }
    }
}

pub(super) fn slope(count: usize) -> Vec<f32> {
    (0..count)
        .map(|at| (PI * (at as f32 + 0.5) / (2 * count) as f32).sin())
        .collect()
}

// Silence, then `slope` in the middle, then the samples as they are.
#[inline(always)]
pub(super) fn open(half: &mut [f32], slope: &[f32]) {
    let silent = (half.len() - slope.len()) / 2;
    half[..silent].fill(0.0);
    let rising = half[silent..].iter_mut().zip(slope);
    rising.for_each(|(sample, gain)| *sample *= gain);
}

#[inline(always)]
pub(super) fn close(half: &mut [f32], slope: &[f32]) {
    let whole = (half.len() - slope.len()) / 2;
    let falling = half[whole..].iter_mut().zip(slope.iter().rev());
    falling.for_each(|(sample, gain)| *sample *= gain);
    half[whole + slope.len()..].fill(0.0);
}

// Two halves into the one the transform takes, as the standard has it.
#[inline(always)]
fn fold(cut: &[f32], folded: &mut [f32]) {
    let half = folded.len() / 2;
    let (first, second) = cut.split_at(2 * half);
    let (a, b) = first.split_at(half);
    let (c, d) = second.split_at(half);
    let (left, right) = folded.split_at_mut(half);
    for (out, (c, d)) in left.iter_mut().zip(c.iter().rev().zip(d)) {
        *out = -c - d;
    }
    for (out, (a, b)) in right.iter_mut().zip(a.iter().zip(b.iter().rev())) {
        *out = a - b;
    }
}

#[cfg(test)]
mod tests;
