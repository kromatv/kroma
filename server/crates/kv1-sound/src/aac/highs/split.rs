use std::f32::consts::PI;

use super::slot::{BANDS, SLOTS, Slot};
use super::tables::FILTER;
use crate::transform::Cosine;

/// How many bands the low notes have.
pub(super) const LOWS: usize = BANDS / 2;
const TAPS: usize = 10 * LOWS;
const PARTS: usize = TAPS / BANDS;
/// How many samples of the frame before are still heard.
const KEPT: usize = TAPS - LOWS;

/// Sets sound at half the rate apart into the lower half of the bands.
pub(super) struct Split {
    cosine: Cosine,
    /// The filter a part at a time, the last of each first.
    filter: [[f32; BANDS]; PARTS],
    turns: [(f32, f32); LOWS],
}

/// The sound that the next frame is heard with.
pub(super) struct Heard(Vec<f32>);

impl Default for Heard {
    fn default() -> Self {
        Self(vec![0.0; KEPT])
    }
}

/// One step of the filter, from the newest sample on. Each part is the other way round
/// than the one before.
pub(super) fn tap(at: usize) -> f32 {
    let size = FILTER[at.min(2 * FILTER.len() - 2 - at)];
    if (at / (2 * BANDS)).is_multiple_of(2) {
        size
    } else {
        -size
    }
}

impl Split {
    pub(super) fn new() -> Self {
        let tap = |part: usize, at: usize| tap(2 * (part * BANDS + BANDS - 1 - at));
        let turn = |band: usize| {
            let angle = -3.0 * PI * (band as f32 + 0.5) / (2 * BANDS) as f32;
            (angle.cos(), angle.sin())
        };
        Self {
            cosine: Cosine::new(LOWS),
            filter: std::array::from_fn(|part| std::array::from_fn(|at| tap(part, at))),
            turns: std::array::from_fn(turn),
        }
    }

    /// The bands of `samples`, a frame of them, one slot after another.
    pub(super) fn bands(&mut self, samples: &[f32], heard: &mut Heard, slots: &mut [Slot]) {
        let sound = &mut heard.0;
        sound.extend_from_slice(samples);
        for (nth, slot) in slots.iter_mut().enumerate().take(SLOTS) {
            let folded = self.folded(&sound[nth * LOWS..][..TAPS]);
            self.turn(&folded, slot);
        }
        sound.drain(..samples.len());
    }

    // What the filter leaves of the sound, the newest sample last.
    fn folded(&self, sound: &[f32]) -> [f32; BANDS] {
        let mut folded = [0.0; BANDS];
        let parts = sound.as_chunks::<BANDS>().0.iter().rev();
        for (part, filter) in parts.zip(&self.filter) {
            for (sum, (sample, tap)) in folded.iter_mut().zip(part.iter().zip(filter)) {
                *sum += sample * tap;
            }
        }
        folded
    }

    fn turn(&mut self, folded: &[f32; BANDS], slot: &mut Slot) {
        let at = |place: usize| (folded[BANDS - 1 - place], folded[place]);
        let even: [f32; LOWS] = std::array::from_fn(|place| at(place).0 - at(place).1);
        let odd: [f32; LOWS] = std::array::from_fn(|place| {
            let (first, last) = at(LOWS - 1 - place);
            first + last
        });
        let (mut cosines, mut sines) = ([0.0; LOWS], [0.0; LOWS]);
        self.cosine.turn(&even, &mut cosines);
        self.cosine.turn(&odd, &mut sines);
        for (band, (re, im)) in self.turns.iter().enumerate() {
            let sine = if band % 2 == 0 {
                sines[band]
            } else {
                -sines[band]
            };
            slot.re[band] = cosines[band] * re - sine * im;
            slot.im[band] = cosines[band] * im + sine * re;
        }
    }
}
