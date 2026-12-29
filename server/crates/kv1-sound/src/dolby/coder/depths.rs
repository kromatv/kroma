//! How finely all lines of a frame are coded, so that it is as good as it can be
//! for its size.

use super::super::allocation::Redo;
use super::super::channel::LINES;
use super::super::model::Model;
use super::exponents::cost;
use super::{BASS, BLOCKS, Voice, head};
use crate::writer::Writer;

/// How many depths there are.
const DEPTHS: usize = 16;
/// What the decoder makes of the numbers the frame has.
const FINEST: u32 = 1023;
const NOTHING: i32 = 240;
/// One more halves no more than this part of a bit for each line that is coded.
const LINES_FOR_A_BIT: u32 = 32;

type Counts = [u32; DEPTHS];

/// The frame's one number for how fine it is, looked for from the one before.
pub(super) struct Depths {
    model: Model,
    fineness: u32,
}

/// What a frame would take: its first two blocks, and all of them.
#[derive(Clone, Copy)]
struct Size {
    begins: u32,
    whole: u32,
    coded: u32,
}

impl Default for Depths {
    fn default() -> Self {
        Self {
            model: Model::usual(),
            fineness: NOTHING as u32,
        }
    }
}

impl Depths {
    /// Codes the lines as finely as the frame has room for.
    pub(super) fn find(&mut self, voices: &mut [Voice]) {
        for voice in &mut *voices {
            let blocks = voice.allocations.iter_mut();
            blocks.for_each(|block| {
                block.set_usual_gain();
                block.redo(Redo::All);
            });
        }
        let told = told(voices);
        let (mut fits, mut too_fine) = (0, FINEST + 1);
        let mut next = self.fineness;
        while fits + 1 < too_fine {
            let size = self.size(voices, next);
            let room = room(size, told);
            if room >= 0 {
                fits = next;
            } else {
                too_fine = next;
            }
            let step = room * i64::from(LINES_FOR_A_BIT) / i64::from(size.coded.max(1));
            if step == 0 && room >= 0 {
                break;
            }
            next = guess(next, step).clamp(fits + 1, too_fine.max(fits + 2) - 1);
        }
        if next != fits {
            self.size(voices, fits);
        }
        self.fineness = fits;
    }

    // Works out how finely each line is coded at `fineness`.
    fn size(&self, voices: &mut [Voice], fineness: u32) -> Size {
        let offset = (fineness as i32 - NOTHING) << 2;
        let mut blocks = [[0; DEPTHS]; BLOCKS];
        for (at, voice) in voices.iter_mut().enumerate() {
            let runs = voice.runs();
            let mut counts = [[0; DEPTHS]; BLOCKS];
            for block in 0..BLOCKS {
                let first = runs[block];
                if first == block {
                    let allocation = &mut voice.allocations[block];
                    allocation.set_offset(offset);
                    let lines = (&(0..voice.end), &voice.exponents[block]);
                    allocation.work_out(lines, &self.model, (at == BASS, false));
                    counts[block] = count(&allocation.depths, voice.end);
                }
                let sum = blocks[block].iter_mut().zip(counts[first]);
                sum.for_each(|(sum, count)| *sum += count);
            }
        }
        let bits = blocks.map(|counts| bits(&counts));
        let coded = blocks.iter().flat_map(|counts| &counts[1..]).sum();
        Size {
            begins: bits[0] + bits[1],
            whole: bits.iter().sum(),
            coded,
        }
    }

    pub(super) fn write(&self, writer: &mut Writer, block: usize) {
        let is_first = block == 0;
        Model::write(writer, is_first);
        writer.flag(is_first);
        if is_first {
            writer.put(self.fineness >> 4, 6);
            for _ in 0..super::CHANNELS {
                writer.put(self.fineness & 15, 4);
                writer.put(super::super::allocation::USUAL_GAIN, 3);
            }
        }
        const NO_CHANGES_AND_NOTHING_SKIPPED: u32 = 0;
        writer.put(NO_CHANGES_AND_NOTHING_SKIPPED, 2);
    }
}

#[cfg(test)]
impl Depths {
    pub(super) fn begin_at(&mut self, fineness: u32) {
        self.fineness = fineness;
    }
}

fn guess(from: u32, step: i64) -> u32 {
    (i64::from(from) + step).clamp(0, i64::from(FINEST)) as u32
}

// What the exponents take, in the first two blocks and in all of them.
fn told(voices: &[Voice]) -> (u32, u32) {
    let mut told = [0; BLOCKS];
    for (at, voice) in voices.iter().enumerate() {
        let runs = told.iter_mut().zip(voice.strategies);
        for (told, strategy) in runs.filter(|(_, strategy)| *strategy != 0) {
            *told += cost(strategy, at == BASS);
        }
    }
    (told[0] + told[1], told.iter().sum())
}

// How many bits are left, where the first two blocks may not go past their part.
fn room(size: Size, told: (u32, u32)) -> i64 {
    let begins = i64::from(head::ROOM_AT_FIRST) - i64::from(size.begins + told.0);
    let whole = i64::from(head::ROOM) - i64::from(size.whole + told.1);
    begins.min(whole)
}

#[inline(always)]
fn count(depths: &[u8; LINES], end: usize) -> Counts {
    let mut counts = [0; DEPTHS];
    for depth in &depths[..end] {
        counts[usize::from(depth & 15)] += 1;
    }
    counts
}

// The coarsest lines share a number, which is told whole where some are missing.
fn bits(counts: &Counts) -> u32 {
    const BITS: Counts = [0, 0, 0, 3, 0, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16];
    let [_, three, five, _, eleven, ..] = counts;
    let shared = 5 * three.div_ceil(3) + 7 * (five.div_ceil(3) + eleven.div_ceil(2));
    let alone = counts.iter().zip(BITS).map(|(count, bits)| count * bits);
    shared + alone.sum::<u32>()
}
