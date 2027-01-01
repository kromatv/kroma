use std::array::from_fn;
use std::f32::consts::PI;

use super::tables::{INTO_EIGHT, INTO_TWO};
use crate::aac::highs::slot::{BANDS, Points, Slot};

/// How many of the lowest bands are split further, and into how many places.
const SPLIT: usize = 3;
const NARROW: usize = 10;
/// How many places there are, the narrow ones first and a band in each of the others.
pub(super) const PLACES: usize = NARROW + BANDS - SPLIT;

const TAPS: usize = 2 * INTO_EIGHT.len() - 1;
const KEPT: usize = TAPS - 1;

/// The band that each narrow place is a part of, and how far what is heard there turns from
/// slot to slot, in eighths of half a turn.
const NARROWS: [(usize, &[f32]); NARROW] = [
    (0, &[1.0]),
    (0, &[3.0]),
    (0, &[5.0, -5.0]),
    (0, &[7.0, -7.0]),
    (0, &[-3.0]),
    (0, &[-1.0]),
    (1, &[0.0]),
    (1, &[8.0]),
    (2, &[0.0]),
    (2, &[8.0]),
];

/// The middle of each narrow place, in bands from the lowest sound on.
const MIDDLES: [f32; NARROW] = [
    0.125, 0.375, 0.625, 0.875, -0.375, -0.125, 1.75, 1.25, 2.25, 2.75,
];

/// Of the bands that are told apart, the one that each narrow place is in, and the bands
/// that each of the others begins with.
const TOLD: [usize; NARROW] = [0, 1, 2, 3, 1, 0, 5, 4, 6, 7];
const EDGES: [usize; 12] = [3, 4, 5, 6, 7, 8, 9, 11, 14, 18, 23, 35];

/// The middle of a place, in bands.
pub(super) fn middle(place: usize) -> f32 {
    let wide = || (place - NARROW + SPLIT) as f32 + 0.5;
    MIDDLES.get(place).copied().unwrap_or_else(wide)
}

/// Which of the bands that are told apart each place is in.
pub(super) fn told() -> [usize; PLACES] {
    from_fn(|place| {
        let wide = || {
            let band = place - NARROW + SPLIT;
            TOLD.len() - 3 + EDGES.partition_point(|edge| *edge <= band)
        };
        TOLD.get(place).copied().unwrap_or_else(wide)
    })
}

/// Splits the lowest bands further.
pub(super) struct Finer {
    filters: [Points<TAPS>; NARROW],
    /// What the next slots are heard with, of each of these bands.
    heard: [Vec<[f32; 2]>; SPLIT],
}

impl Finer {
    pub(super) fn new() -> Self {
        Self {
            filters: NARROWS.map(|(band, turns)| filter(band, turns)),
            heard: from_fn(|_| vec![[0.0; 2]; KEPT]),
        }
    }

    /// Forgets what was heard.
    pub(super) fn begin(&mut self) {
        self.heard.iter_mut().for_each(|heard| heard.fill([0.0; 2]));
    }

    /// What is in each place at the slots of a frame, where `ahead` are as many slots that
    /// come later by half the filter.
    pub(super) fn places(&mut self, slots: &[Slot], ahead: &[Slot]) -> Vec<Points<PLACES>> {
        for (band, heard) in self.heard.iter_mut().enumerate() {
            heard.extend(ahead.iter().map(|slot| [slot.re[band], slot.im[band]]));
        }
        let each = slots.iter().enumerate().map(|(nth, slot)| {
            let mut places = Points::SILENT;
            places.re[NARROW..].copy_from_slice(&slot.re[SPLIT..]);
            places.im[NARROW..].copy_from_slice(&slot.im[SPLIT..]);
            for (at, ((band, _), filter)) in NARROWS.iter().zip(&self.filters).enumerate() {
                [places.re[at], places.im[at]] =
                    filtered(&self.heard[*band][nth..][..TAPS], filter);
            }
            places
        });
        let places = each.collect();
        for heard in &mut self.heard {
            heard.drain(..ahead.len());
        }
        places
    }
}

/// The bands again.
pub(super) fn whole(places: &Points<PLACES>) -> Slot {
    let mut slot = Slot::SILENT;
    slot.re[SPLIT..].copy_from_slice(&places.re[NARROW..]);
    slot.im[SPLIT..].copy_from_slice(&places.im[NARROW..]);
    for (at, (band, _)) in NARROWS.iter().enumerate() {
        slot.re[*band] += places.re[at];
        slot.im[*band] += places.im[at];
    }
    slot
}

// What takes one place out of a band, the oldest slot first.
fn filter(band: usize, turns: &[f32]) -> Points<TAPS> {
    let sizes = if band == 0 { INTO_EIGHT } else { INTO_TWO };
    let size = |tap: usize| sizes[tap.min(KEPT - tap)];
    let angle = |tap: usize, turn: &f32| turn * PI / 8.0 * ((KEPT / 2) as f32 - tap as f32);
    Points {
        re: from_fn(|tap| {
            turns
                .iter()
                .map(|turn| size(tap) * angle(tap, turn).cos())
                .sum()
        }),
        im: from_fn(|tap| {
            turns
                .iter()
                .map(|turn| size(tap) * angle(tap, turn).sin())
                .sum()
        }),
    }
}

fn filtered(heard: &[[f32; 2]], filter: &Points<TAPS>) -> [f32; 2] {
    let taps = heard.iter().zip(filter.re.iter().zip(&filter.im));
    taps.fold([0.0; 2], |[re, im], ([a, b], (c, d))| {
        [re + a * c - b * d, im + a * d + b * c]
    })
}

#[cfg(test)]
mod tests;
