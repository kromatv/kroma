mod depths;

use super::adaptive;
use super::channel::{BASS, COUNT, Channel, SHARED};
use super::coupling::Coupling;
use super::extension::Extension;
use super::frame::Frame;
use super::mantissas::Mantissas;
use super::model::Model;
use super::noise::Noise;
use super::plan::{Offsets, Plan};
use super::sides::Sides;
use crate::bits::Bits;

const STEREO: u32 = 2;

/// Reads the blocks of a frame, each of which may leave out what is as in the
/// one before.
#[derive(Default)]
pub(super) struct Blocks {
    pub(super) channels: [Channel; COUNT],
    /// How much louder each of the two languages is made, or all channels.
    pub(super) loudness: [f32; 2],
    coupling: Coupling,
    extension: Extension,
    model: Model,
    sides: Sides,
    noise: Noise,
    has_leak: bool,
}

/// One block of a frame.
#[derive(Clone, Copy)]
pub(super) struct Place<'a> {
    pub(super) frame: &'a Frame,
    pub(super) plan: &'a Plan,
    pub(super) at: usize,
}

/// The channels a block has in two halves.
pub(super) type Halved = [bool; COUNT];

impl Blocks {
    /// Reads what a frame says once, for its blocks to be read after it.
    pub(super) fn begin(&mut self, bits: &mut Bits<'_>, frame: &Frame) -> Plan {
        self.model.halved = frame.halved;
        self.model.rate = frame.rate;
        self.coupling.begin(frame);
        self.extension.begin();
        self.has_leak = !frame.is_enhanced;
        let plan = if frame.is_enhanced {
            Plan::read(bits, frame)
        } else {
            Plan::PLAIN
        };
        if let Offsets::Frame(offset) = plan.offsets {
            self.channels
                .iter_mut()
                .for_each(|channel| channel.allocation.set_offset(offset));
        }
        plan
    }

    /// Reads a block into the lines of its channels, or `None` where the frame
    /// cannot be read any further.
    #[inline(always)]
    pub(super) fn read(&mut self, bits: &mut Bits<'_>, place: Place<'_>) -> Option<Halved> {
        let Place { frame, plan, at } = place;
        let is_halved = flags(bits, frame, (plan.tells.shapes, false));
        let is_noisy = flags(bits, frame, (plan.tells.noise, true));
        self.read_loudness(bits, place);
        self.extension.read(bits, (frame, at == 0))?;
        self.read_coupling(bits, place)?;
        self.read_sides(bits, place);
        self.read_exponents(bits, place)?;
        self.model
            .read(bits, (plan.tells.model, at == 0), &mut self.channels);
        self.read_offsets(bits, place);
        self.read_gains(bits, place);
        self.read_changes(bits, place);
        self.work_out(place);
        if plan.tells.skipped && bits.flag() {
            let bytes = bits.take(9) as usize;
            bits.skip(bytes * 8);
        }
        self.read_lines(bits, place, &is_noisy);
        self.finish(place, &is_noisy);
        Some(is_halved)
    }

    fn read_loudness(&mut self, bits: &mut Bits<'_>, Place { frame, at, .. }: Place<'_>) {
        let programs = if frame.layout == 0 { 2 } else { 1 };
        for loudness in &mut self.loudness[..programs] {
            if bits.flag() {
                let exponent = bits.signed(3) - 5;
                *loudness = 2f32.powi(exponent) * (bits.take(5) | 0x20) as f32;
            } else if at == 0 {
                *loudness = 1.0;
            }
        }
    }

    fn read_coupling(&mut self, bits: &mut Bits<'_>, place: Place<'_>) -> Option<()> {
        let Place { frame, plan, at } = place;
        let change = match frame.is_enhanced {
            true => plan.sharing[at],
            false => bits.flag().then(|| bits.flag()),
        };
        match change {
            Some(true) => {
                let first = (frame, at == 0);
                self.channels[SHARED].span = self.coupling.change(bits, first, &self.extension)?;
            }
            Some(false) => {
                self.coupling.stop();
                self.has_leak = !frame.is_enhanced;
            }
            None => {}
        }
        self.coupling.read(bits, frame);
        Some(())
    }

    fn read_sides(&mut self, bits: &mut Bits<'_>, Place { frame, at, .. }: Place<'_>) {
        if frame.layout == STEREO && (frame.is_enhanced && at == 0 || bits.flag()) {
            let shared = self
                .coupling
                .is_on
                .then(|| self.channels[SHARED].span.start);
            self.sides.read(bits, (shared, self.extension.start()));
        }
    }

    fn read_exponents(&mut self, bits: &mut Bits<'_>, place: Place<'_>) -> Option<()> {
        let Place { frame, plan, at } = place;
        let mut strategies = plan.strategies[at];
        if !frame.is_enhanced {
            for channel in frame.coded(self.coupling.is_on) {
                strategies[channel] = bits.take(if channel == BASS { 1 } else { 2 }) as u8;
            }
        }
        for channel in frame.full().filter(|channel| strategies[*channel] != 0) {
            let end = self.read_end(bits, channel)?;
            self.channels[channel].span = 0..end;
        }
        self.channels[BASS].span = 0..7;
        for channel in frame.coded(self.coupling.is_on) {
            self.channels[channel].read_exponents(bits, (channel, strategies[channel]));
        }
        Some(())
    }

    // The line a channel ends before: its own, or where others begin to be used.
    fn read_end(&self, bits: &mut Bits<'_>, channel: usize) -> Option<usize> {
        const WIDEST: usize = 60;
        if self.coupling.shares[channel] {
            return Some(self.channels[SHARED].span.start);
        }
        if self.extension.is_made[channel] {
            return self.extension.start();
        }
        let width = bits.take(6) as usize;
        (width <= WIDEST).then_some(width * 3 + 73)
    }

    // The lines of the shared channel come after those of the first that has a
    // share of it.
    #[inline(always)]
    fn read_lines(&mut self, bits: &mut Bits<'_>, place: Place<'_>, is_noisy: &[bool; COUNT]) {
        let mut mantissas = Mantissas::default();
        let mut has_shared = !self.coupling.is_on;
        for channel in place.frame.coded(false) {
            self.read_channel(bits, (place, channel), (&mut mantissas, is_noisy[channel]));
            if !has_shared && self.coupling.shares[channel] {
                has_shared = true;
                self.read_channel(bits, (place, SHARED), (&mut mantissas, true));
            }
        }
    }

    #[inline(always)]
    fn read_channel(
        &mut self,
        bits: &mut Bits<'_>,
        (Place { plan, at, .. }, channel): (Place<'_>, usize),
        (mantissas, is_noisy): (&mut Mantissas, bool),
    ) {
        let is_adaptive = plan.is_adaptive[channel];
        let channel = &mut self.channels[channel];
        if !is_adaptive {
            return mantissas.read(bits, channel, is_noisy.then_some(&mut self.noise));
        }
        if at == 0 {
            adaptive::read(bits, channel, &mut self.noise);
        }
        adaptive::show(channel, at);
    }

    fn finish(&mut self, Place { frame, plan, .. }: Place<'_>, is_noisy: &[bool; COUNT]) {
        if self.coupling.is_on {
            self.coupling.give(&mut self.channels, frame, is_noisy);
        }
        if frame.layout == STEREO {
            self.sides.join(&mut self.channels);
        }
        if self.extension.start().is_some() {
            for at in frame
                .full()
                .filter(|channel| self.extension.is_made[*channel])
            {
                let how = (plan.softened[at], &mut self.noise);
                self.extension.make(at, &mut self.channels[at].lines, how);
            }
        }
    }
}

// One flag for each full channel where they are told, or `usual` for all.
fn flags(bits: &mut Bits<'_>, frame: &Frame, (is_told, usual): (bool, bool)) -> [bool; COUNT] {
    let mut flags = [usual; COUNT];
    if is_told {
        flags[frame.full()]
            .iter_mut()
            .for_each(|flag| *flag = bits.flag());
    }
    flags
}

#[cfg(test)]
mod tests;
