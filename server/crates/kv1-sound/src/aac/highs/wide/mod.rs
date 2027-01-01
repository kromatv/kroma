//! One channel that is told to be two (parametric stereo): each side is made of the channel
//! and of its echo, as ISO/IEC 14496-3 tells it.

mod echo;
mod places;
mod steps;
mod tables;
mod told;
mod turned;

use std::array::from_fn;

use super::side::Side;
use super::slot::{BANDS, SLOTS, Slot};
use echo::Echo;
use places::{Finer, PLACES, whole};
use told::WIDTHS;
pub(super) use told::{Part, Width};
use turned::{MIDDLE, Turn};

/// What makes two channels of one.
pub(super) struct Wide {
    told: [usize; PLACES],
    /// What is told of the frame.
    parts: Vec<Part>,
    finer: Finer,
    echo: Echo,
    /// How each band is turned by now.
    turns: [Turn; WIDTHS],
    /// The left and the right.
    both: [Vec<Slot>; 2],
}

impl Default for Wide {
    fn default() -> Self {
        Self {
            told: places::told(),
            parts: Vec::new(),
            finer: Finer::new(),
            echo: Echo::new(),
            turns: [MIDDLE; WIDTHS],
            both: [const { Vec::new() }; 2],
        }
    }
}

impl Wide {
    /// Goes by `parts` in the frame that comes next.
    pub(super) fn follow(&mut self, parts: Vec<Part>) {
        self.parts = parts;
    }

    /// Forgets what was heard.
    pub(super) fn begin(&mut self) {
        self.finer.begin();
        self.echo = Echo::new();
    }

    /// Makes the two of what `side` has of this frame.
    pub(super) fn hear(&mut self, side: &Side) {
        let mut slots = vec![Slot::SILENT; SLOTS];
        side.add(1.0, &mut slots);
        let places = self.finer.places(&slots, side.newest());
        self.both.iter_mut().for_each(Vec::clear);
        for (heard, turns) in places.iter().zip(self.turns()) {
            let echo = self.echo.next(heard);
            let loud = |of: usize| self.told.map(|told| turns[told][of]);
            for (at, slots) in self.both.iter_mut().enumerate() {
                let made = heard.times(&loud(at)).with(&echo, &loud(2 + at));
                slots.push(whole(&made));
            }
        }
    }

    /// Adds what is heard on the left and on the right to `slots`, so many times as loud.
    pub(super) fn add(&self, loud: [f32; 2], slots: &mut [Slot]) {
        for (loud, heard) in loud.iter().zip(&self.both) {
            for (slot, heard) in slots.iter_mut().zip(heard) {
                *slot = slot.with(heard, &[*loud; BANDS]);
            }
        }
    }

    // How the bands are turned in each slot: bit by bit to what the next part tells.
    fn turns(&mut self) -> Vec<[Turn; WIDTHS]> {
        let mut turns = Vec::with_capacity(SLOTS);
        for part in std::mem::take(&mut self.parts) {
            let (from, slots) = (self.turns, part.until - turns.len());
            let each = (1..=slots).map(|nth| nth as f32 / slots as f32);
            turns.extend(each.map(|share| between((&from, &part.turns), share)));
            self.turns = part.turns;
        }
        turns.resize(SLOTS, self.turns);
        turns
    }
}

fn between((from, to): (&[Turn; WIDTHS], &[Turn; WIDTHS]), share: f32) -> [Turn; WIDTHS] {
    from_fn(|band| from_fn(|of| from[band][of] + share * (to[band][of] - from[band][of])))
}

#[cfg(test)]
mod tests;
