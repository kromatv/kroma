use std::f64::consts::PI;

use super::blocks::Halved;
use super::channel::{Channel, LINES};
use super::frame::Frame;
use crate::transform::Cosine;

const HALF: usize = LINES / 2;
const LOUDEST: f32 = 32_768.0;

/// Turns the lines of all channels into two. They are mixed before they are
/// turned into sound, so that six channels cost no more than two.
pub(super) struct Mixer {
    whole: Cosine,
    half: Cosine,
    slope: [f32; LINES],
    /// What each of the two still sounds like after its last block.
    fading: [[f32; LINES]; 2],
}

/// The lines of one of the two, those in one piece and those in two halves.
struct Mixed {
    whole: [f32; LINES],
    halves: [f32; LINES],
    has_whole: bool,
    has_halves: bool,
}

impl Mixer {
    pub(super) fn new() -> Self {
        Self {
            whole: Cosine::new(LINES),
            half: Cosine::new(HALF),
            slope: slope(),
            fading: [[0.0; LINES]; 2],
        }
    }

    /// Adds `blocks` of silence to `sound`.
    pub(super) fn silence(&mut self, blocks: usize, sound: &mut Vec<f32>) {
        sound.resize(sound.len() + blocks * 2 * LINES, 0.0);
        self.fading = [[0.0; LINES]; 2];
    }

    /// Adds a block to `sound`, a left and a right sample after another.
    #[inline(always)]
    pub(super) fn mix(
        &mut self,
        (frame, channels): (&Frame, &[Channel]),
        (is_halved, loudness): (&Halved, [f32; 2]),
        sound: &mut Vec<f32>,
    ) {
        let gains = gains(frame);
        let mut sides = [[0.0; LINES]; 2];
        for (side, samples) in sides.iter_mut().enumerate() {
            let gain = |channel: usize| {
                let program = if frame.layout == 0 { channel - 1 } else { 0 };
                gains[channel - 1][side] * loudness[program]
            };
            let mut mixed = Mixed::SILENT;
            for channel in frame.full() {
                mixed.add(&channels[channel].lines, gain(channel), is_halved[channel]);
            }
            let block = mixed.sound(&mut self.whole, &mut self.half);
            overlap(&self.slope, &block, (&mut self.fading[side], samples));
        }
        let [left, right] = &sides;
        sound.extend(
            left.iter()
                .zip(right)
                .flat_map(|(left, right)| [*left, *right]),
        );
    }
}

// The block that fades in over the one before, and what is left of it for the
// next.
#[inline(always)]
fn overlap(
    slope: &[f32; LINES],
    block: &[f32; 2 * LINES],
    (fading, samples): (&mut [f32; LINES], &mut [f32; LINES]),
) {
    let (now, later) = block.split_at(LINES);
    for at in 0..LINES {
        samples[at] = (now[at] * slope[at] + fading[at]) * LOUDEST;
        fading[at] = later[at] * slope[LINES - 1 - at];
    }
}

impl Mixed {
    const SILENT: Self = Self {
        whole: [0.0; LINES],
        halves: [0.0; LINES],
        has_whole: false,
        has_halves: false,
    };
    #[inline(always)]
    fn add(&mut self, lines: &[f32; LINES], gain: f32, is_halved: bool) {
        if gain == 0.0 {
            return;
        }
        let (mixed, is_there) = if is_halved {
            (&mut self.halves, &mut self.has_halves)
        } else {
            (&mut self.whole, &mut self.has_whole)
        };
        *is_there = true;
        mixed
            .iter_mut()
            .zip(lines)
            .for_each(|(mixed, line)| *mixed += line * gain);
    }

    // Twice as many samples as lines, the second half of which overlaps with the
    // next block.
    #[inline(always)]
    fn sound(&self, whole: &mut Cosine, half: &mut Cosine) -> [f32; 2 * LINES] {
        let mut sound = [0f32; 2 * LINES];
        if self.has_whole {
            let mut turned = [0f32; LINES];
            whole.turn(&self.whole, &mut turned);
            for at in 0..HALF {
                sound[at] = -turned[HALF + at];
                sound[HALF + at] = turned[LINES - 1 - at];
                sound[LINES + at] = turned[HALF - 1 - at];
                sound[LINES + HALF + at] = turned[at];
            }
        }
        if self.has_halves {
            let (first, second) = halves(&self.halves, half);
            for at in 0..HALF {
                sound[at] -= first[at];
                sound[HALF + at] += first[HALF - 1 - at];
                sound[LINES + at] += second[HALF - 1 - at];
                sound[LINES + HALF + at] += second[at];
            }
        }
        sound
    }
}

// The lines of the two halves come in turn.
fn halves(lines: &[f32; LINES], half: &mut Cosine) -> ([f32; HALF], [f32; HALF]) {
    let mut turned = |first: usize| {
        let mut lines = lines.iter().skip(first).step_by(2);
        let lines: [f32; HALF] = std::array::from_fn(|_| lines.next().copied().unwrap_or(0.0));
        let mut sound = [0f32; HALF];
        half.turn(&lines, &mut sound);
        sound
    };
    (turned(0), turned(1))
}

// How loud each full channel goes into the left and the right, by layout.
fn gains(frame: &Frame) -> [[f32; 2]; 5] {
    const ALIKE: [f32; 2] = [std::f32::consts::FRAC_1_SQRT_2; 2];
    const LEFT: [f32; 2] = [1.0, 0.0];
    const RIGHT: [f32; 2] = [0.0, 1.0];
    const NONE: [f32; 2] = [0.0; 2];
    let center = [frame.mix.center(); 2];
    let around = frame.mix.around();
    let behind = [around * std::f32::consts::FRAC_1_SQRT_2; 2];
    let (left, right) = ([around, 0.0], [0.0, around]);
    match frame.layout {
        0 | 2 => [LEFT, RIGHT, NONE, NONE, NONE],
        1 => [ALIKE, NONE, NONE, NONE, NONE],
        3 => [LEFT, center, RIGHT, NONE, NONE],
        4 => [LEFT, RIGHT, behind, NONE, NONE],
        5 => [LEFT, center, RIGHT, behind, NONE],
        6 => [LEFT, RIGHT, left, right, NONE],
        _ => [LEFT, center, RIGHT, left, right],
    }
}

// The rising half of the window blocks overlap with, made of a Kaiser window.
fn slope() -> [f32; LINES] {
    const SHARPNESS: f64 = 5.0;
    let across = |at: usize| 2.0 * at as f64 / LINES as f64 - 1.0;
    let kaiser = |at: usize| bessel(PI * SHARPNESS * (1.0 - across(at).powi(2)).max(0.0).sqrt());
    let window: Vec<f64> = (0..=LINES).map(kaiser).collect();
    let all: f64 = window.iter().sum();
    let mut sum = 0.0;
    std::array::from_fn(|at| {
        sum += window[at];
        (sum / all).sqrt() as f32
    })
}

// The modified Bessel function of the first kind, of order zero.
fn bessel(x: f64) -> f64 {
    let terms = (1..60).scan(1.0, |term, k| {
        *term *= (x / 2.0 / f64::from(k)).powi(2);
        Some(*term)
    });
    terms.fold(1.0, |sum, term| sum + term)
}

#[cfg(test)]
mod tests;
