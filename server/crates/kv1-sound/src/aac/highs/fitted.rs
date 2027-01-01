mod gains;

use std::ops::Range;

use super::bands::Bands;
use super::head::Limits;
use super::hiss::NOISE;
use super::slot::{BANDS, PerBand, Slot};
use super::told::Told;
pub(super) use gains::Gains;
use gains::{Aim, Part};

/// How much the gains of a slot count, and those of the ones before it, the last first.
const SMOOTH: [f32; BEFORE + 1] = [
    0.333_333_33,
    0.301_502_83,
    0.218_169_5,
    0.115_163_83,
    0.031_830_5,
];
const BEFORE: usize = 4;

/// What the next frame goes on from.
#[derive(Default)]
pub(super) struct Fitted {
    /// The gains of the last slots, the last first.
    before: Vec<Gains>,
    /// The bands a tone was put in last.
    tones: Option<[bool; BANDS]>,
    /// Whether the next part begins with a sudden sound.
    is_sudden: bool,
    hiss: usize,
    turn: usize,
}

/// The gains of a part, and the bands they are for.
struct Strength<'a> {
    gains: &'a Gains,
    all: Range<usize>,
    is_sudden: bool,
    is_smooth: bool,
}

impl Fitted {
    /// Begins anew where the bands change.
    pub(super) fn begin(&mut self) {
        self.before.clear();
        self.hiss = 0;
    }

    /// Makes the high notes in `slots` as loud as they are told.
    pub(super) fn fit(
        &mut self,
        told: &Told,
        (bands, limits): (&Bands, &Limits),
        slots: &mut [Slot],
    ) {
        let parts = told.loud.len();
        let tones = tones(told, bands);
        let begun = |nth: usize| told.grid.sudden.is_none_or(|sudden| nth >= sudden);
        for (nth, edges) in told.grid.edges.windows(2).enumerate() {
            let slots = &mut slots[2 * edges[0]..2 * edges[1]];
            let is_sudden = told.grid.sudden == Some(nth) || (nth == 0 && self.is_sudden);
            let part = Part {
                aim: Aim::of((told, nth), bands),
                tones: self.heard(&tones, begun(nth)),
                is_sudden,
                limits,
            };
            let gains = part.gains(slots, bands);
            let strength = Strength {
                gains: &gains,
                all: bands.all(),
                is_sudden,
                is_smooth: !limits.is_sharp && !is_sudden,
            };
            self.apply(&strength, slots);
        }
        self.tones = Some(self.heard(&tones, begun(parts - 1)));
        self.is_sudden = told.grid.sudden == Some(parts);
    }

    // The tones that are heard already: all of them from the sudden sound on, and before
    // it those that were.
    fn heard(&self, tones: &[bool; BANDS], begun: bool) -> [bool; BANDS] {
        let before = self.tones.unwrap_or([false; BANDS]);
        std::array::from_fn(|band| tones[band] && (begun || before[band]))
    }

    fn apply(&mut self, strength: &Strength<'_>, slots: &mut [Slot]) {
        let gains = strength.gains;
        self.before.resize_with(BEFORE, || gains.clone());
        for (nth, slot) in slots.iter_mut().enumerate() {
            if strength.is_smooth && nth < BEFORE {
                let smoothed = self.smoothed(nth, strength);
                self.play(&smoothed, strength, slot);
            } else {
                self.play(gains, strength, slot);
            }
        }
        self.before.rotate_right(slots.len().min(BEFORE));
        self.before
            .iter_mut()
            .take(slots.len())
            .for_each(|before| before.clone_from(gains));
    }

    // The gains of the slot number `nth` of a part, with those before it.
    fn smoothed(&self, nth: usize, Strength { gains, all, .. }: &Strength<'_>) -> Gains {
        let mut smoothed = Gains::NONE;
        let (own, others) = SMOOTH.split_at(nth + 1);
        smoothed.add(own.iter().sum(), gains, all.clone());
        for (share, before) in others.iter().zip(&self.before) {
            smoothed.add(*share, before, all.clone());
        }
        smoothed
    }

    fn play(&mut self, smoothed: &Gains, strength: &Strength<'_>, slot: &mut Slot) {
        let Strength { gains, all, .. } = strength;
        smoothed.strengthen(slot, all.clone());
        if !strength.is_sudden {
            hiss(
                (&smoothed.noise, &gains.tone),
                (all.clone(), self.hiss),
                slot,
            );
        }
        sound((&gains.tone, self.turn), all.clone(), slot);
        self.hiss = (self.hiss + all.len()) % NOISE.len();
        self.turn = (self.turn + 1) % 4;
    }
}

// Noise goes in the bands that no tone is in, from the one after `from` on.
fn hiss((noise, tones): (&PerBand, &PerBand), (all, from): (Range<usize>, usize), slot: &mut Slot) {
    for (at, band) in all.enumerate() {
        let (re, im) = NOISE[(from + at + 1) % NOISE.len()];
        let loud = if tones[band] == 0.0 { noise[band] } else { 0.0 };
        slot.re[band] += loud * re;
        slot.im[band] += loud * im;
    }
}

// The band in the middle of each that a tone is told in.
fn tones(told: &Told, bands: &Bands) -> [bool; BANDS] {
    let mut tones = [false; BANDS];
    for (edges, _) in bands
        .fine
        .windows(2)
        .zip(&told.tones)
        .filter(|(_, tone)| **tone)
    {
        tones[(edges[0] + edges[1]) / 2] = true;
    }
    tones
}

// A tone turns by a quarter each slot, every second one the other way.
fn sound((tones, turn): (&PerBand, usize), all: Range<usize>, slot: &mut Slot) {
    const QUARTERS: [f32; 4] = [1.0, 0.0, -1.0, 0.0];
    let (re, im) = (QUARTERS[turn], QUARTERS[(turn + 3) % 4]);
    for band in all {
        slot.re[band] += tones[band] * re;
        slot.im[band] += tones[band] * if band % 2 == 0 { im } else { -im };
    }
}

#[cfg(test)]
mod tests;
