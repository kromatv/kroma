use std::ops::Range;

use super::bands::{Bands, MOST_NOISE, Patch};
use super::slot::{BANDS, PerBand, Slot};
use super::split::LOWS;

/// How many slots later than they are heard the low notes are made into high ones.
pub(super) const LATER: usize = 2;
/// How many slots the low notes are followed over.
const FOLLOWED: usize = 38;

/// What each band takes from the two slots before, for its tones to be left out.
struct Steady {
    one: Slot,
    two: Slot,
}

/// How much of the tones each band of noise leaves out.
#[derive(Clone, Default)]
pub(super) struct Calm {
    told: [u8; MOST_NOISE],
    amounts: [f32; MOST_NOISE],
}

impl Calm {
    /// Moves towards what is told now.
    pub(super) fn follow(&mut self, told: &[u8]) {
        const LEAST: f32 = 0.015_625;
        let each = self.amounts.iter_mut().zip(self.told.iter_mut().zip(told));
        for (amount, (before, now)) in each {
            let aim = aim(std::mem::replace(before, *now), *now);
            let share = if aim < *amount { 0.75 } else { 0.90625 };
            let moved = share * aim + (1.0 - share) * *amount;
            *amount = if moved < LEAST { 0.0 } else { moved };
        }
    }
}

fn aim(before: u8, now: u8) -> f32 {
    match (before, now) {
        (1, 0) | (0, 1) => 0.6,
        (_, 0) => 0.0,
        (_, 1) => 0.75,
        (_, 2) => 0.9,
        _ => 0.98,
    }
}

/// Makes the high notes out of the low ones. The one at `slots` follows the two before
/// it in `low`.
pub(super) fn raise(
    low: &[Slot],
    (bands, calm): (&Bands, &Calm),
    (slots, high): (Range<usize>, &mut [Slot]),
) {
    let steady = Steady::of(low);
    for patch in &bands.patches {
        let taken = steady.taken(patch, (bands, calm));
        for at in slots.clone() {
            let [two, one, now] = [0, 1, LATER].map(|later| &low[at + later]);
            copy(patch, now, &mut high[at]);
            add(patch, (&taken.one, one), &mut high[at]);
            add(patch, (&taken.two, two), &mut high[at]);
        }
    }
}

fn copy(patch: &Patch, low: &Slot, high: &mut Slot) {
    let Patch { from, to } = patch;
    high.re[to.clone()].copy_from_slice(&low.re[*from..][..to.len()]);
    high.im[to.clone()].copy_from_slice(&low.im[*from..][..to.len()]);
}

fn add(Patch { from, to }: &Patch, (taken, low): (&Slot, &Slot), high: &mut Slot) {
    let count = to.len();
    let (re, im) = (&low.re[*from..][..count], &low.im[*from..][..count]);
    let (by_re, by_im) = (&taken.re[to.clone()], &taken.im[to.clone()]);
    let (to_re, to_im) = (&mut high.re[to.clone()], &mut high.im[to.clone()]);
    for at in 0..count {
        to_re[at] += re[at] * by_re[at] - im[at] * by_im[at];
        to_im[at] += re[at] * by_im[at] + im[at] * by_re[at];
    }
}

impl Steady {
    /// What tells each band best from the two slots before it.
    fn of(low: &[Slot]) -> Self {
        let sums = Sums::of(low);
        let mut steady = Self {
            one: Slot::SILENT,
            two: Slot::SILENT,
        };
        for band in 0..LOWS {
            let [one, two] = sums.best(band);
            (steady.one.re[band], steady.one.im[band]) = one;
            (steady.two.re[band], steady.two.im[band]) = two;
        }
        steady
    }

    /// The same for the bands that `patch` makes, as much as each is to be calm.
    fn taken(&self, patch: &Patch, (bands, calm): (&Bands, &Calm)) -> Self {
        let mut taken = Self {
            one: Slot::SILENT,
            two: Slot::SILENT,
        };
        for (from, to) in (patch.from..).zip(patch.to.clone()) {
            let noise = bands.noise.partition_point(|edge| *edge <= to);
            let amount = calm.amounts[noise - 1];
            taken.one.re[to] = self.one.re[from] * amount;
            taken.one.im[to] = self.one.im[from] * amount;
            taken.two.re[to] = self.two.re[from] * amount * amount;
            taken.two.im[to] = self.two.im[from] * amount * amount;
        }
        taken
    }
}

/// How alike each band is to itself one and two slots before.
struct Sums {
    /// Against itself, from the second slot on and from the first.
    alone: [PerBand; 2],
    /// Against the slot before, from the third on and from the second.
    next: [Slot; 2],
    apart: Slot,
}

impl Sums {
    fn of(low: &[Slot]) -> Self {
        let mut sums = Self {
            alone: [[0.0; BANDS]; 2],
            next: [Slot::SILENT, Slot::SILENT],
            apart: Slot::SILENT,
        };
        for slots in low[..=FOLLOWED + 1].windows(3) {
            let [two, one, now] = slots else { continue };
            weigh(one, &mut sums.alone[0]);
            weigh(two, &mut sums.alone[1]);
            compare((now, one), &mut sums.next[0]);
            compare((one, two), &mut sums.next[1]);
            compare((now, two), &mut sums.apart);
        }
        sums
    }

    fn best(&self, band: usize) -> [(f32, f32); 2] {
        const MOST: f32 = 16.0;
        const NEARLY: f32 = 1.0 + 1e-6;
        let at = |slot: &Slot| (slot.re[band], slot.im[band]);
        let (first, second) = (self.alone[0][band], self.alone[1][band]);
        let [one, both] = self.next.each_ref().map(at);
        let apart = at(&self.apart);
        let scale = second * first - size(both) / NEARLY;
        let two = if scale == 0.0 {
            (0.0, 0.0)
        } else {
            let (re, im) = times(one, both);
            (
                (re - apart.0 * first) / scale,
                (im - apart.1 * first) / scale,
            )
        };
        let one = if first == 0.0 {
            (0.0, 0.0)
        } else {
            let (re, im) = times(two, (both.0, -both.1));
            (-(one.0 + re) / first, -(one.1 + im) / first)
        };
        if size(one) >= MOST || size(two) >= MOST {
            return [(0.0, 0.0); 2];
        }
        [one, two]
    }
}

fn size((re, im): (f32, f32)) -> f32 {
    re * re + im * im
}

fn times(one: (f32, f32), other: (f32, f32)) -> (f32, f32) {
    (
        one.0 * other.0 - one.1 * other.1,
        one.0 * other.1 + one.1 * other.0,
    )
}

fn weigh(slot: &Slot, sums: &mut PerBand) {
    for band in 0..LOWS {
        sums[band] += slot.re[band] * slot.re[band] + slot.im[band] * slot.im[band];
    }
}

fn compare((now, before): (&Slot, &Slot), sums: &mut Slot) {
    for band in 0..LOWS {
        sums.re[band] += now.re[band] * before.re[band] + now.im[band] * before.im[band];
        sums.im[band] += now.im[band] * before.re[band] - now.re[band] * before.im[band];
    }
}

#[cfg(test)]
mod tests;
