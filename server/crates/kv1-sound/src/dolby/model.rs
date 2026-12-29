use super::allocation::Redo;
use super::channel::Channel;
use crate::bits::Bits;
use crate::writer::Writer;

const FLOORS: [i32; 8] = [0x2F0, 0x2B0, 0x270, 0x230, 0x1F0, 0x170, 0xF0, -2048];

const KNEE_CODE: u32 = 3;
const KNEE: i32 = 0xB00;

/// What the coder took the ear to be like, for all channels.
#[derive(Default)]
pub(super) struct Model {
    /// How soon a loud sound stops hiding those above it, and how much of it
    /// goes on hiding the far ones.
    pub(super) fast_decay: i32,
    pub(super) slow_decay: i32,
    pub(super) slow_gain: i32,
    /// Under what level more is hidden.
    pub(super) knee: i32,
    pub(super) floor: i32,
    /// How many times the rate is halved, and its place among 48, 44.1 and 32
    /// kHz.
    pub(super) halved: u32,
    pub(super) rate: usize,
}

impl Model {
    /// The one frames are made with here, at 48 kHz.
    pub(super) fn usual() -> Self {
        Self {
            fast_decay: 83,
            slow_decay: 19,
            slow_gain: 0x4D8,
            knee: KNEE,
            floor: -2048,
            halved: 0,
            rate: 0,
        }
    }

    /// Tells the same, where it `is_told`.
    pub(super) fn write(writer: &mut Writer, is_told: bool) {
        writer.flag(is_told);
        if is_told {
            const DECAYS_AND_GAIN: u32 = 0b10_01_01;
            const NO_FLOOR: u32 = 0b111;
            writer.put(DECAYS_AND_GAIN << 5 | KNEE_CODE << 3 | NO_FLOOR, 11);
        }
    }

    /// Reads it where `is_told` is set. A frame that never tells it has the
    /// usual one from its first block on.
    pub(super) fn read(
        &mut self,
        bits: &mut Bits<'_>,
        (is_told, is_first): (bool, bool),
        channels: &mut [Channel],
    ) {
        if is_told && bits.flag() {
            self.slow_decay = [15, 17, 19, 21][bits.take(2) as usize] >> self.halved;
            self.fast_decay = [63, 83, 103, 123][bits.take(2) as usize] >> self.halved;
            self.slow_gain = [0x540, 0x4D8, 0x478, 0x410][bits.take(2) as usize];
            self.knee = [0, 0x700, 0x900, 0xB00][bits.take(2) as usize];
            self.floor = FLOORS[bits.take(3) as usize];
        } else if !is_told && is_first {
            self.slow_decay = 19 >> self.halved;
            self.fast_decay = 83 >> self.halved;
            self.slow_gain = 0x4D8;
            self.knee = 0x900;
            self.floor = -2048;
        } else {
            return;
        }
        channels
            .iter_mut()
            .for_each(|channel| channel.allocation.redo(Redo::Hiding));
    }
}

#[cfg(test)]
mod tests;
