mod enhanced;
mod plain;

use std::f32::consts::{FRAC_1_SQRT_2, SQRT_2};

use crate::bits::Bits;

const SYNC: [u8; 2] = [0x0B, 0x77];
const FIRST_ENHANCED: u32 = 11;
const LAST_ENHANCED: u32 = 16;

/// One frame, by its header.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Frame {
    pub(super) is_enhanced: bool,
    /// Holds channels that go with those of the frame before it.
    pub(super) is_dependent: bool,
    /// Holds what a plain frame can be made of again.
    pub(super) is_convertible: bool,
    pub(super) size: usize,
    pub(super) blocks: u32,
    pub(super) rate_code: u32,
    /// Its rate among 48, 44.1 and 32 kHz, 3 being none of them, and how many
    /// times that is halved.
    pub(super) rate: usize,
    pub(super) halved: u32,
    pub(super) version: u32,
    pub(super) service: u32,
    pub(super) layout: u32,
    pub(super) has_bass: bool,
    pub(super) size_code: u32,
    /// Which channels a dependent frame holds.
    pub(super) places: u32,
    /// How many objects are packed in the sound, where there are any.
    pub(super) objects: Option<u8>,
    pub(super) mix: Mix,
    /// The bit its header ends before.
    pub(super) body: usize,
}

/// How loud the channel in the middle and those around go into two, each a
/// place among the gains.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Mix {
    center: usize,
    around: usize,
}

impl Default for Mix {
    fn default() -> Self {
        Self::USUAL
    }
}

impl Mix {
    // From 3 dB louder down in steps of 1.5, and nothing at all.
    const GAINS: [f32; 8] = [
        SQRT_2,
        1.189_207_1,
        1.0,
        0.840_896_4,
        FRAC_1_SQRT_2,
        0.594_603_6,
        0.5,
        0.0,
    ];
    const LOUDEST_AROUND: usize = 3;
    const USUAL: Self = Self {
        center: 5,
        around: 6,
    };

    pub(super) fn center(self) -> f32 {
        Self::GAINS[self.center]
    }

    pub(super) fn around(self) -> f32 {
        Self::GAINS[self.around]
    }

    fn tell_center(&mut self, bits: &mut Bits<'_>) {
        self.center = bits.take(3) as usize;
    }

    fn tell_around(&mut self, bits: &mut Bits<'_>) {
        self.around = (bits.take(3) as usize).max(Self::LOUDEST_AROUND);
    }
}

impl Frame {
    pub(super) fn read(bytes: &[u8]) -> Option<Self> {
        if bytes.len() < 8 || !bytes.starts_with(&SYNC) {
            return None;
        }
        match u32::from(bytes[5] >> 3) {
            0..FIRST_ENHANCED => plain::read(bytes),
            FIRST_ENHANCED..=LAST_ENHANCED => Some(enhanced::read(bytes)),
            _ => None,
        }
    }

    // Two where it holds two languages, each with a header of its own.
    fn programs(&self) -> u32 {
        if self.layout == 0 { 2 } else { 1 }
    }

    fn has_center(&self) -> bool {
        self.layout & 1 != 0 && self.layout != 1
    }

    fn has_around(&self) -> bool {
        self.layout & 4 != 0
    }

    // What anyone may add at the end of the header, where objects are told.
    fn close(mut self, bits: &mut Bits<'_>) -> Self {
        self.body = bits.passed() + 1;
        if bits.flag() {
            let size = bits.take(6) as usize + 1;
            self.body = bits.passed() + size * 8;
            bits.skip(7);
            self.objects = (size > 1 && bits.flag()).then(|| bits.take(8) as u8);
        }
        self
    }
}

#[cfg(test)]
mod tests;
