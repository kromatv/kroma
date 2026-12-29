use std::ops::Range;

use super::bands::{Bands, MOST, STEP};
use super::channel::{COUNT, Channel, SHARED};
use super::extension::Extension;
use super::frame::Frame;
use super::tables::SHARED_BANDS;
use crate::bits::Bits;

/// The line the shared channel may begin at.
const FIRST: usize = 37;
const STEREO: u32 = 2;

/// The high lines several channels share, and how much of them each has.
#[derive(Default)]
pub(super) struct Coupling {
    pub(super) is_on: bool,
    pub(super) shares: [bool; COUNT],
    bands: Bands,
    loudness: [[f32; MOST]; COUNT],
    has_sides: bool,
    // The bands in which the second channel is the first one turned around.
    is_turned: [bool; MOST],
    is_told: [bool; COUNT],
}

impl Coupling {
    /// Forgets what an enhanced frame has to say again.
    pub(super) fn begin(&mut self, frame: &Frame) {
        if frame.is_enhanced {
            self.is_on = false;
            self.shares = [false; COUNT];
        }
        self.is_told = [false; COUNT];
    }

    /// Begins to share, or no longer does. `None` where the frame cannot be
    /// read; else the lines the shared channel has.
    pub(super) fn change(
        &mut self,
        bits: &mut Bits<'_>,
        (frame, is_first): (&Frame, bool),
        extension: &Extension,
    ) -> Option<Range<usize>> {
        self.is_on = false;
        let is_unknown = frame.is_enhanced && bits.flag();
        if is_unknown {
            return None;
        }
        self.read_shares(bits, frame);
        let first = bits.take(4) as usize;
        let end = extension.start().map(|start| (start - FIRST) / STEP);
        let end = end.unwrap_or_else(|| bits.take(4) as usize + 3);
        if first >= end {
            return None;
        }
        let is_told = !frame.is_enhanced || bits.flag();
        let usual = is_first.then_some(&SHARED_BANDS[..]);
        self.bands.read(bits, first..end, (is_told, usual))?;
        self.is_on = true;
        Some(first * STEP + FIRST..end * STEP + FIRST)
    }

    fn read_shares(&mut self, bits: &mut Bits<'_>, frame: &Frame) {
        let must = frame.is_enhanced && frame.layout == STEREO;
        for shares in &mut self.shares[frame.full()] {
            *shares = must || bits.flag();
        }
        self.has_sides = frame.layout == STEREO && bits.flag();
    }

    pub(super) fn stop(&mut self) {
        *self = Self {
            bands: std::mem::take(&mut self.bands),
            ..Self::default()
        };
    }

    /// Reads how much of the shared lines each channel has.
    pub(super) fn read(&mut self, bits: &mut Bits<'_>, frame: &Frame) {
        if !self.is_on {
            return;
        }
        let mut is_told = false;
        for channel in frame.full() {
            is_told |= self.read_channel(bits, frame, channel);
        }
        if frame.layout == STEREO && is_told {
            let bands = self.is_turned[..self.bands.sizes().len()].iter_mut();
            bands.for_each(|is_turned| *is_turned = self.has_sides && bits.flag());
        }
    }

    // Whether the block says anew how much `channel` has.
    fn read_channel(&mut self, bits: &mut Bits<'_>, frame: &Frame, channel: usize) -> bool {
        if !self.shares[channel] {
            self.is_told[channel] = false;
            return false;
        }
        let must = frame.is_enhanced && !self.is_told[channel];
        if !must && !bits.flag() {
            return false;
        }
        self.is_told[channel] = true;
        let all = bits.take(2) as i32 * 3;
        for loudness in &mut self.loudness[channel][..self.bands.sizes().len()] {
            *loudness = share(bits, all);
        }
        true
    }

    /// Gives each channel its share. A line that was given no bits is left out
    /// of a channel that is not `noisy`.
    pub(super) fn give(&self, channels: &mut [Channel; COUNT], frame: &Frame, noisy: &[bool]) {
        let (shared, full) = channels.split_at_mut(1);
        let shared = &shared[SHARED];
        for channel in frame.full().filter(|channel| self.shares[*channel]) {
            let lines = &mut full[channel - 1].lines;
            let mut from = shared.span.start;
            for (band, size) in self.bands.sizes().iter().enumerate() {
                let is_turned = channel == 2 && self.is_turned[band];
                let loudness = self.loudness[channel][band];
                let loudness = if is_turned { -loudness } else { loudness };
                let band = from..from + size;
                hand_over(
                    shared,
                    &mut lines[band.clone()],
                    (band, loudness, noisy[channel]),
                );
                from += size;
            }
            lines[from..].fill(0.0);
        }
    }
}

// The lines in `band` of the shared channel, as loud as one that has them is.
#[inline(always)]
fn hand_over(
    shared: &Channel,
    lines: &mut [f32],
    (band, loudness, is_noisy): (Range<usize>, f32, bool),
) {
    let given = shared.lines[band.clone()].iter();
    let given = given.zip(&shared.allocation.depths[band]);
    for (line, (value, depth)) in lines.iter_mut().zip(given) {
        let is_heard = is_noisy || *depth != 0;
        *line = if is_heard { value * loudness } else { 0.0 };
    }
}

fn share(bits: &mut Bits<'_>, all: i32) -> f32 {
    const FRACTIONS: u32 = 15;
    let (exponent, value) = (bits.take(4), bits.take(4) as f32);
    let value = if exponent == FRACTIONS {
        value / 2.0
    } else {
        (value + 16.0) / 4.0
    };
    value * 2f32.powi(-(exponent as i32) - all)
}

#[cfg(test)]
mod tests;
