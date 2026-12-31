use std::f32::consts::PI;

use super::shape::Shape;
use crate::aac::spectrum::{FIRST_SHORT, close, open, slope};
use crate::aac::window::Window;
use crate::aac::{LINES, SHORT};
use crate::transform::Cosine;

/// Turns the lines of a frame back into samples.
pub(super) struct Overlap {
    long: Cosine,
    short: Cosine,
    sine: Slopes,
    kaiser: Slopes,
}

struct Slopes {
    long: Vec<f32>,
    short: Vec<f32>,
}

/// What the frame before left of a channel, for the next one to be heard over it.
#[derive(Default)]
pub(super) struct Before {
    /// None at all where nothing is heard any more.
    waiting: Vec<f32>,
    is_kaiser: bool,
}

impl Before {
    /// What is still heard of a channel the next frame has nothing of.
    pub(super) fn left(self) -> Vec<f32> {
        self.waiting
    }
}

impl Overlap {
    pub(super) fn new() -> Self {
        Self {
            long: Cosine::new(LINES),
            short: Cosine::new(SHORT),
            sine: Slopes {
                long: slope(LINES),
                short: slope(SHORT),
            },
            kaiser: Slopes {
                long: kaiser(LINES, 4.0),
                short: kaiser(SHORT, 6.0),
            },
        }
    }

    /// The samples `lines` and the frame before come to. What follows them waits in
    /// `before`.
    pub(super) fn heard(
        &mut self,
        (shape, lines): (&Shape, &[f32]),
        before: &mut Before,
    ) -> Vec<f32> {
        let mut cut = vec![0.0; 2 * LINES];
        let opened_by = std::mem::replace(&mut before.is_kaiser, shape.is_kaiser);
        if shape.is_short() {
            self.short_blocks(lines, [opened_by, shape.is_kaiser], &mut cut);
        } else {
            unfold(&mut self.long, lines, &mut cut);
            let (first, second) = cut.split_at_mut(LINES);
            open(first, self.slope(opened_by, shape.window == Window::Stop));
            close(
                second,
                self.slope(shape.is_kaiser, shape.window == Window::Start),
            );
        }
        let after = cut.split_off(LINES);
        let waiting = std::mem::replace(&mut before.waiting, after);
        cut.iter_mut()
            .zip(waiting)
            .for_each(|(sample, waiting)| *sample += waiting);
        cut
    }

    fn short_blocks(&mut self, lines: &[f32], [opened_by, is_kaiser]: [bool; 2], cut: &mut [f32]) {
        for (nth, lines) in lines.as_chunks::<SHORT>().0.iter().enumerate() {
            let mut block = [0.0; 2 * SHORT];
            unfold(&mut self.short, lines, &mut block);
            let (first, second) = block.split_at_mut(SHORT);
            open(
                first,
                self.slope(if nth == 0 { opened_by } else { is_kaiser }, true),
            );
            close(second, self.slope(is_kaiser, true));
            let over = &mut cut[FIRST_SHORT + nth * SHORT..];
            over.iter_mut()
                .zip(block)
                .for_each(|(sample, more)| *sample += more);
        }
    }

    fn slope(&self, is_kaiser: bool, is_short: bool) -> &[f32] {
        let slopes = if is_kaiser { &self.kaiser } else { &self.sine };
        if is_short {
            &slopes.short
        } else {
            &slopes.long
        }
    }
}

// The samples of `lines`, twice as many, each half still folded over itself.
fn unfold(cosine: &mut Cosine, lines: &[f32], samples: &mut [f32]) {
    let half = lines.len() / 2;
    let whole = 1.0 / (4 * half) as f32;
    let mut held = [0.0; LINES];
    let folded = &mut held[..2 * half];
    cosine.turn(lines, folded);
    folded.iter_mut().for_each(|sample| *sample *= whole);
    let (second, first) = folded.split_at(half);
    let (rising, falling) = samples.split_at_mut(2 * half);
    rising[..half].copy_from_slice(first);
    turn_round(first, &mut rising[half..]);
    turn_round(second, &mut falling[..half]);
    let last = falling[half..].iter_mut().zip(second);
    last.for_each(|(at, sample)| *at = -sample);
}

// The last first, each the other side of zero.
fn turn_round(samples: &[f32], to: &mut [f32]) {
    let each = to.iter_mut().zip(samples.iter().rev());
    each.for_each(|(at, sample)| *at = -sample);
}

// The rising half of a window derived from that of Kaiser and Bessel.
fn kaiser(count: usize, alpha: f32) -> Vec<f32> {
    let half = count as f32 / 2.0;
    let weight = |at: usize| {
        let off = (at as f32 - half) / half;
        bessel(PI * alpha * (1.0 - off * off).max(0.0).sqrt())
    };
    let weights: Vec<f64> = (0..=count).map(|at| f64::from(weight(at))).collect();
    let all: f64 = weights.iter().sum();
    let mut sum = 0.0;
    let each = weights[..count].iter().map(|weight| {
        sum += weight;
        (sum / all).sqrt() as f32
    });
    each.collect()
}

fn bessel(of: f32) -> f32 {
    const TERMS: usize = 40;
    let quarter = f64::from(of) * f64::from(of) / 4.0;
    let terms = (1..TERMS).scan(1.0f64, |term, at| {
        *term *= quarter / (at * at) as f64;
        Some(*term)
    });
    (1.0 + terms.sum::<f64>()) as f32
}

#[cfg(test)]
mod tests;
