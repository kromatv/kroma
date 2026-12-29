//! What a block says of how finely lines are coded.

use super::super::channel::{BASS, COUNT, Channel, SHARED};
use super::super::plan::{Offsets, coarse_offset, fine_offset};
use super::{Blocks, Place};
use crate::bits::Bits;

impl Blocks {
    pub(super) fn read_offsets(&mut self, bits: &mut Bits<'_>, place: Place<'_>) {
        let Place { frame, plan, at } = place;
        let is_told = match plan.offsets {
            Offsets::Frame(_) => false,
            _ => frame.is_enhanced && at == 0 || bits.flag(),
        };
        if !is_told {
            return;
        }
        let coarse = coarse_offset(bits);
        let mut offset = None;
        for channel in frame.coded(self.coupling.is_on) {
            let told = offset.filter(|_| plan.offsets == Offsets::Block);
            let told = told.unwrap_or_else(|| fine_offset(bits, coarse));
            offset = Some(told);
            let allocation = &mut self.channels[channel].allocation;
            allocation.set_offset(told);
            if !frame.is_enhanced {
                allocation.read_fast_gain(bits);
            }
        }
    }

    pub(super) fn read_gains(&mut self, bits: &mut Bits<'_>, place: Place<'_>) {
        if place.frame.is_enhanced {
            self.read_fast_gains(bits, place);
        }
        if self.coupling.is_on {
            let must = !self.has_leak;
            self.has_leak = true;
            if must || bits.flag() {
                self.channels[SHARED].allocation.read_leak(bits);
            }
        }
    }

    fn read_fast_gains(&mut self, bits: &mut Bits<'_>, Place { frame, plan, at }: Place<'_>) {
        if plan.tells.gains && bits.flag() {
            for channel in frame.coded(self.coupling.is_on) {
                self.channels[channel].allocation.read_fast_gain(bits);
            }
        } else if at == 0 {
            for channel in &mut self.channels {
                channel.allocation.set_usual_gain();
            }
        }
        if frame.is_convertible {
            bits.skip_told(10);
        }
    }

    pub(super) fn read_changes(&mut self, bits: &mut Bits<'_>, place: Place<'_>) {
        const NEW: u32 = 1;
        let Place { frame, plan, at } = place;
        if plan.tells.changes && bits.flag() {
            let coded = || {
                frame
                    .coded(self.coupling.is_on)
                    .filter(|channel| *channel != BASS)
            };
            let mut told = [0; COUNT];
            coded().for_each(|channel| told[channel] = bits.take(2));
            for channel in coded().filter(|channel| told[*channel] != 0) {
                let allocation = &mut self.channels[channel].allocation;
                match told[channel] {
                    NEW => allocation.read_changes(bits),
                    _ => allocation.change_nothing(),
                }
            }
        } else if at == 0 {
            self.channels
                .iter_mut()
                .for_each(|channel| channel.allocation.change_nothing());
        }
    }

    pub(super) fn work_out(&mut self, Place { frame, plan, .. }: Place<'_>) {
        for at in frame.coded(self.coupling.is_on) {
            let Channel {
                span,
                exponents,
                allocation,
                ..
            } = &mut self.channels[at];
            allocation.work_out(
                (span, exponents),
                &self.model,
                (at == BASS, plan.is_adaptive[at]),
            );
        }
    }
}

#[cfg(test)]
mod tests;
