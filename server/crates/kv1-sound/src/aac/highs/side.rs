use std::ops::Range;

use super::bands::Bands;
use super::fitted::Fitted;
use super::head::Head;
use super::raised::{Calm, LATER, raise};
use super::slot::{PerBand, SLOTS, Slot};
use super::split::{Heard, LOWS, Split};
use super::told::Told;

/// How many slots of the frame before are still needed, or begin the next one.
const KEPT: usize = 8;

/// The bands of one channel.
pub(super) struct Side {
    heard: Heard,
    /// Those that are heard, after the last ones of the frame before.
    low: Vec<Slot>,
    /// Those made from them, and the first ones of the next frame.
    high: Vec<Slot>,
    calm: Calm,
    fitted: Fitted,
    /// Which bands are made, before the slot at `seam` and from it on.
    made: [Range<usize>; 2],
    seam: usize,
    /// The slot that what was made ends at.
    until: usize,
}

const NONE: Range<usize> = LOWS..LOWS;

impl Default for Side {
    fn default() -> Self {
        Self {
            heard: Heard::default(),
            low: vec![Slot::SILENT; KEPT + SLOTS],
            high: vec![Slot::SILENT; SLOTS + KEPT],
            calm: Calm::default(),
            fitted: Fitted::default(),
            made: [NONE; 2],
            seam: 0,
            until: 0,
        }
    }
}

impl Side {
    /// Hears the low notes of a frame, and makes the high ones as they are `told`.
    pub(super) fn hear(
        &mut self,
        samples: &[f32],
        told: Option<(&Told, (&Head, &Bands))>,
        split: &mut Split,
    ) {
        go_on(&mut self.low);
        go_on(&mut self.high);
        silence(&mut self.low[..KEPT], self.made[1].start..LOWS);
        split.bands(samples, &mut self.heard, &mut self.low[KEPT..]);
        self.made.swap(0, 1);
        self.seam = self.until.saturating_sub(SLOTS);
        self.high[self.seam..].fill(Slot::SILENT);
        if let Some((told, by)) = told {
            self.make(told, by);
        } else {
            self.made[1] = NONE;
            self.until = SLOTS;
            self.fitted = Fitted::default();
        }
    }

    fn make(&mut self, told: &Told, (head, bands): (&Head, &Bands)) {
        let edges = &told.grid.edges;
        let slots = 2 * edges[0]..2 * edges[edges.len() - 1];
        self.calm.follow(&told.calm);
        raise(
            &self.low,
            (bands, &self.calm),
            (slots.clone(), &mut self.high),
        );
        self.fitted.fit(told, (bands, &head.limits), &mut self.high);
        self.made[1] = bands.all();
        self.until = slots.end;
    }

    /// Begins anew where the bands change.
    pub(super) fn begin(&mut self) {
        self.fitted.begin();
    }

    /// The low notes that came last, which are heard some slots later.
    pub(super) fn newest(&self) -> &[Slot] {
        &self.low[KEPT..]
    }

    /// Adds all its bands to `slots`, so many times as loud.
    pub(super) fn add(&self, loud: f32, slots: &mut [Slot]) {
        for (at, slot) in slots.iter_mut().enumerate() {
            let made = &self.made[usize::from(at >= self.seam)];
            add(loud, (&self.low[at + LATER], 0..made.start), slot);
            add(loud, (&self.high[at], made.clone()), slot);
        }
    }
}

// The last slots of a frame are the first of the next.
fn go_on(slots: &mut [Slot]) {
    let (first, last) = slots.split_at_mut(SLOTS);
    first[..KEPT].clone_from_slice(last);
}

// What the frame before had as high notes is not heard again as low ones.
fn silence(slots: &mut [Slot], bands: Range<usize>) {
    for slot in slots {
        slot.re[bands.clone()].fill(0.0);
        slot.im[bands.clone()].fill(0.0);
    }
}

fn add(loud: f32, (from, bands): (&Slot, Range<usize>), to: &mut Slot) {
    let each = |from: &PerBand, to: &mut PerBand| {
        let sums = to[bands.clone()].iter_mut();
        sums.zip(&from[bands.clone()])
            .for_each(|(sum, more)| *sum += loud * more);
    };
    each(&from.re, &mut to.re);
    each(&from.im, &mut to.im);
}

#[cfg(test)]
mod tests;
