//! What is left of each line once it is halved, as finely as it is coded.

use super::{BLOCKS, Voice};
use crate::writer::Writer;

/// The number of a line, of which each group of coarse ones has one.
#[derive(Clone, Copy, Default)]
struct Code {
    number: u32,
    width: u32,
}

/// A number that several lines share: where it is, and how many it still takes.
#[derive(Clone, Copy, Default)]
struct Shared {
    at: usize,
    left: u32,
}

/// The numbers of one block, in the order they are told.
#[derive(Default)]
pub(super) struct Codes {
    codes: Vec<Code>,
    three: Shared,
    five: Shared,
    eleven: Shared,
}

impl Codes {
    pub(super) fn write(&mut self, writer: &mut Writer, voices: &[Voice], block: usize) {
        self.codes.clear();
        for shared in [&mut self.three, &mut self.five, &mut self.eleven] {
            shared.left = 0;
        }
        for voice in voices {
            self.read(voice, block);
        }
        for code in &self.codes {
            writer.put(code.number, code.width);
        }
    }

    fn read(&mut self, voice: &Voice, block: usize) {
        let first = voice.runs()[block.min(BLOCKS - 1)];
        let depths = &voice.allocations[first].depths[..voice.end];
        let lines = voice.lines[block].iter().zip(&voice.exponents[first]);
        for (depth, (line, exponent)) in depths.iter().zip(lines) {
            let value = line * f32::from_bits((127 + u32::from(*exponent)) << 23);
            self.add(*depth, value);
        }
    }

    #[inline(always)]
    fn add(&mut self, depth: u8, value: f32) {
        const WIDTHS: [u32; 10] = [5, 6, 7, 8, 9, 10, 11, 12, 14, 16];
        match depth {
            0 => {}
            1 => together(&mut self.codes, &mut self.three, (level(value, 3), 3, 5, 3)),
            2 => together(&mut self.codes, &mut self.five, (level(value, 5), 5, 7, 3)),
            3 => alone(&mut self.codes, level(value, 7), 3),
            4 => together(
                &mut self.codes,
                &mut self.eleven,
                (level(value, 11), 11, 7, 2),
            ),
            5 => alone(&mut self.codes, level(value, 15), 4),
            _ => {
                let width = WIDTHS[usize::from(depth - 6).min(9)];
                alone(&mut self.codes, fraction(value, width), width);
            }
        }
    }
}

#[inline(always)]
fn alone(codes: &mut Vec<Code>, number: u32, width: u32) {
    codes.push(Code { number, width });
}

// The first of those that share a number is worth the most in it.
#[inline(always)]
fn together(
    codes: &mut Vec<Code>,
    shared: &mut Shared,
    (level, levels, width, each): (u32, u32, u32, u32),
) {
    if shared.left == 0 {
        *shared = Shared {
            at: codes.len(),
            left: each,
        };
        codes.push(Code { number: 0, width });
    }
    shared.left -= 1;
    codes[shared.at].number += level * levels.pow(shared.left);
}

// The nearest of `levels` between -1 and 1.
#[inline(always)]
fn level(value: f32, levels: u32) -> u32 {
    (((value + 1.0) * levels as f32 * 0.5) as u32).min(levels - 1)
}

// The nearest fraction of `width` bits, which may be under zero.
#[inline(always)]
fn fraction(value: f32, width: u32) -> u32 {
    let half = (1u32 << (width - 1)) as f32;
    let nearest = (value * half + half + 0.5) as u32;
    let highest = (1 << width) - 1;
    (nearest.min(highest) ^ 1 << (width - 1)) & highest
}
