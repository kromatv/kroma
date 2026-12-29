use crate::opus::range::Packed;

/// The most lines of a band, and one more than the most pulses.
const MOST: usize = 176 + 1;
const FEWEST: usize = 16;

// How many ways there are to give so many pulses to so many lines, the first of
// which is not negative and has one at least. It is the same with the two
// numbers exchanged, and the lesser is never above 14 for what fits in 32 bits.
static WAYS: [[u32; MOST + 1]; FEWEST] = ways();

const fn ways() -> [[u32; MOST + 1]; FEWEST] {
    let mut ways = [[0u32; MOST + 1]; FEWEST];
    let mut lines = 1;
    while lines < FEWEST {
        ways[lines][1] = 1;
        let mut pulses = 2;
        while pulses <= MOST {
            let fewer = ways[lines][pulses - 1].wrapping_add(ways[lines - 1][pulses - 1]);
            ways[lines][pulses] = ways[lines - 1][pulses].wrapping_add(fewer);
            pulses += 1;
        }
        lines += 1;
    }
    ways
}

#[inline(always)]
fn way(lines: usize, pulses: usize) -> u32 {
    WAYS[lines.min(pulses)][lines.max(pulses)]
}

/// Reads where `count` pulses are, and gives the sum of their squares.
pub(super) fn read(packed: &mut Packed, count: usize, pulses: &mut [i32]) -> f32 {
    let all = way(pulses.len(), count).wrapping_add(way(pulses.len(), count + 1));
    let mut which = packed.below(all);
    let mut left = count;
    let mut energy = 0;
    let lines = (1..=pulses.len()).rev();
    for (lines, pulse) in lines.zip(pulses) {
        let positive = way(lines, left + 1);
        let is_negative = which >= positive;
        if is_negative {
            which -= positive;
        }
        let before = left;
        while way(lines, left) > which {
            left -= 1;
        }
        which -= way(lines, left);
        let here = (before - left) as i32;
        *pulse = if is_negative { -here } else { here };
        energy += here * here;
    }
    energy as f32
}

#[cfg(test)]
mod tests;
