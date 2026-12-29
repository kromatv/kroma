use super::counts::{COUNTS, DENSITY, HALVES, LAST_BIT, SIGNS};
use super::frame::Kind;
use crate::opus::range::Packed;

const BLOCK: usize = 16;
const MORE: usize = 17;

/// Reads the pulses of a frame that make its sound, once its outline and its
/// echoes are put on them. `pulses` is a whole number of blocks of 16.
pub(super) fn read(packed: &mut Packed, kind: Kind, pulses: &mut [i32]) {
    let density = packed.one_of(&DENSITY[usize::from(kind.has_voice())], 8);
    let mut counts = [(0, 0); 20];
    let (blocks, _) = pulses.as_chunks_mut::<BLOCK>();
    let counts = &mut counts[..blocks.len()];
    for told in counts.iter_mut() {
        *told = count(packed, density);
    }
    for (block, (count, _)) in blocks.iter_mut().zip(&*counts) {
        share(packed, *count, block);
    }
    for (block, (_, bits)) in blocks.iter_mut().zip(&*counts) {
        for pulse in block {
            for _ in 0..*bits {
                *pulse = *pulse << 1 | packed.one_of(&LAST_BIT, 8) as i32;
            }
        }
    }
    let counts = counts.iter().map(|(count, _)| *count);
    for (block, count) in blocks.iter_mut().zip(counts) {
        turn(packed, SIGNS[kind.place()][count.min(6)], block);
    }
}

// Which of the pulses go down.
fn turn(packed: &mut Packed, sign: u8, block: &mut [i32; BLOCK]) {
    for pulse in block.iter_mut().filter(|pulse| **pulse > 0) {
        if packed.one_of(&[sign, 0], 8) == 0 {
            *pulse = -*pulse;
        }
    }
}

// How many pulses a block has, and how many more bits each of them.
fn count(packed: &mut Packed, density: usize) -> (usize, u32) {
    let mut bits = 0;
    let mut count = packed.one_of(&COUNTS[density], 8);
    while count == MORE {
        bits += 1;
        let table = &COUNTS[9][usize::from(bits == 10)..];
        count = packed.one_of(table, 8);
    }
    (count, bits)
}

// Gives `count` pulses to each half of the samples, and to each half of those.
fn share(packed: &mut Packed, count: usize, pulses: &mut [i32]) {
    let half = pulses.len() / 2;
    if count == 0 {
        pulses.fill(0);
    } else if half == 0 {
        pulses[0] = count as i32;
    } else {
        let first = packed.one_of(HALVES[half.ilog2() as usize][count - 1], 8);
        let (before, after) = pulses.split_at_mut(half);
        share(packed, first, before);
        share(packed, count - first, after);
    }
}

#[cfg(test)]
mod tests;
