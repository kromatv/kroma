mod hiding;

use std::ops::Range;

use hiding::Hiding;

use super::channel::LINES;
use super::model::Model;
use super::tables::{ADAPTIVE, BAND_OF, BAND_STARTS, HEARING, LOUDER, PLAIN};
use crate::bits::Bits;

const BANDS: usize = 50;
const NOTHING_CODED: i32 = -960;
/// The gain of a frame that tells none, among the eight there are.
pub(super) const USUAL_GAIN: u32 = 4;

/// How much of the allocation has to be worked out again.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord)]
pub(super) enum Redo {
    #[default]
    Nothing,
    Depths,
    Hiding,
    All,
}

/// How finely each line of a channel is coded, worked out here as the coder did
/// and never sent.
pub(super) struct Allocation {
    /// How finely, as a place in the tables of what that means.
    pub(super) depths: [u8; LINES],
    /// How much finer than what is hidden.
    offset: i32,
    /// How much of a loud sound hides those just above it.
    fast_gain: i32,
    /// What the far bands of the shared channel begin with.
    leak: (i32, i32),
    redo: Redo,
    levels: [i16; LINES],
    bands: [i16; BANDS + 1],
    hidden: [i16; BANDS],
    changes: [(u8, u8, u8); 8],
    changed: usize,
}

impl Default for Allocation {
    fn default() -> Self {
        Self {
            depths: [0; LINES],
            offset: 0,
            fast_gain: 0,
            leak: (0, 0),
            redo: Redo::Nothing,
            levels: [0; LINES],
            bands: [0; BANDS + 1],
            hidden: [0; BANDS],
            changes: [(0, 0, 0); 8],
            changed: 0,
        }
    }
}

// Makes `held` what is `told`, with something to do again where it was not.
fn set<T: PartialEq>(held: &mut T, told: T, (due, redo): (&mut Redo, Redo)) {
    if *held != told {
        *held = told;
        *due = (*due).max(redo);
    }
}

impl Allocation {
    pub(super) fn redo(&mut self, redo: Redo) {
        self.redo = self.redo.max(redo);
    }

    pub(super) fn set_offset(&mut self, offset: i32) {
        set(&mut self.offset, offset, (&mut self.redo, Redo::Depths));
    }

    /// Has the gain of a frame that tells none.
    pub(super) fn set_usual_gain(&mut self) {
        self.set_gain((USUAL_GAIN as i32 + 1) * 128);
    }

    fn set_gain(&mut self, gain: i32) {
        set(&mut self.fast_gain, gain, (&mut self.redo, Redo::Hiding));
    }

    /// Reads its gain, one of eight.
    pub(super) fn read_fast_gain(&mut self, bits: &mut Bits<'_>) {
        self.set_gain((bits.take(3) as i32 + 1) * 128);
    }

    pub(super) fn read_leak(&mut self, bits: &mut Bits<'_>) {
        let leak = (bits.take(3) as i32, bits.take(3) as i32);
        set(&mut self.leak, leak, (&mut self.redo, Redo::Hiding));
    }

    /// Reads where more or less is hidden than was worked out.
    pub(super) fn read_changes(&mut self, bits: &mut Bits<'_>) {
        self.changed = bits.take(3) as usize + 1;
        for change in &mut self.changes[..self.changed] {
            *change = (bits.take(5) as u8, bits.take(4) as u8, bits.take(3) as u8);
        }
        self.redo(Redo::Hiding);
    }

    pub(super) fn change_nothing(&mut self) {
        set(&mut self.changed, 0, (&mut self.redo, Redo::Hiding));
    }

    /// Works out the depths of the lines in `span`, as far as it is needed.
    pub(super) fn work_out(
        &mut self,
        (span, exponents): (&Range<usize>, &[u8; LINES]),
        model: &Model,
        (is_bass, is_adaptive): (bool, bool),
    ) {
        if self.redo == Redo::Nothing || span.is_empty() {
            return;
        }
        let bands = usize::from(BAND_OF[span.start])..usize::from(BAND_OF[span.end - 1]) + 1;
        if self.redo == Redo::All {
            self.measure(span, exponents, &bands);
        }
        if self.redo >= Redo::Hiding {
            self.hide(&bands, model, is_bass);
        }
        let depths = if is_adaptive { &ADAPTIVE } else { &PLAIN };
        self.deepen(span, model.floor, (&bands, depths));
        self.redo = Redo::Nothing;
    }

    // How loud each line and each band is.
    fn measure(&mut self, span: &Range<usize>, exponents: &[u8; LINES], bands: &Range<usize>) {
        let levels = self.levels.iter_mut().zip(exponents);
        for (level, exponent) in levels.take(span.end).skip(span.start) {
            *level = 3072 - (i16::from(*exponent) << 7);
        }
        for band in bands.clone() {
            let levels = &self.levels[lines(band, span)];
            let levels = levels.iter().map(|level| i32::from(*level));
            self.bands[band] = levels.reduce(together).unwrap_or_default() as i16;
        }
    }

    // How loud a sound may be in each band without being heard.
    fn hide(&mut self, bands: &Range<usize>, model: &Model, is_bass: bool) {
        let mut hiding = Hiding::new((&self.bands, self.fast_gain, self.leak), model, is_bass);
        let mut hidden = [0i32; BANDS];
        let far = if bands.start == 0 {
            hiding.low(&mut hidden, bands.end)
        } else {
            bands.start
        };
        for (band, hidden) in hidden.iter_mut().enumerate().take(bands.end).skip(far) {
            *hidden = hiding.fades(band);
        }
        for band in bands.clone() {
            let under = (model.knee - i32::from(self.bands[band])).max(0) >> 2;
            let heard_from = HEARING[band >> model.halved][model.rate];
            self.hidden[band] = (hidden[band] + under).max(i32::from(heard_from)) as i16;
        }
        self.change(bands.start);
    }

    fn change(&mut self, first: usize) {
        const STEP: i16 = 128;
        let mut band = first;
        for (skipped, length, by) in &self.changes[..self.changed] {
            band += usize::from(*skipped);
            let by = i16::from(*by) - if *by >= 4 { 3 } else { 4 };
            let changed = self.hidden.iter_mut().skip(band).take(usize::from(*length));
            changed.for_each(|hidden| *hidden += by * STEP);
            band += usize::from(*length);
        }
    }

    fn deepen(
        &mut self,
        span: &Range<usize>,
        floor: i32,
        (bands, depths): (&Range<usize>, &[u8; 64]),
    ) {
        const WHOLE_STEPS: i32 = 0x1FE0;
        if self.offset == NOTHING_CODED {
            return self.depths[span.clone()].fill(0);
        }
        for band in bands.clone() {
            let hidden = i32::from(self.hidden[band]) - self.offset - floor;
            let hidden = (hidden.max(0) & WHOLE_STEPS) + floor;
            let lines = lines(band, span);
            for (depth, level) in self.depths[lines.clone()]
                .iter_mut()
                .zip(&self.levels[lines])
            {
                let above = (i32::from(*level) - hidden) >> 5;
                *depth = depths[above.clamp(0, 63) as usize];
            }
        }
    }
}

// The lines of `band` that are in `span`.
fn lines(band: usize, span: &Range<usize>) -> Range<usize> {
    let start = usize::from(BAND_STARTS[band]).max(span.start);
    start..usize::from(BAND_STARTS[band + 1]).min(span.end)
}

fn together(one: i32, other: i32) -> i32 {
    let louder = one.max(other);
    let apart = louder - ((one + other + 1) >> 1);
    louder + i32::from(LOUDER[apart.min(255) as usize])
}

#[cfg(test)]
mod tests;
