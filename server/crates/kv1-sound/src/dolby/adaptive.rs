//! Lines whose six blocks are coded together, where a sound holds still.

use super::channel::Channel;
use super::mantissas::HALVED;
use super::noise::Noise;
use super::vectors::{VECTORS1, VECTORS2, VECTORS3, VECTORS4, VECTORS5, VECTORS6, VECTORS7};
use crate::bits::Bits;

// How many bits each depth has.
const WIDTHS: [usize; 20] = [
    0, 2, 3, 4, 5, 7, 8, 9, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16,
];
// The first depth that is a number and not the place of six of them.
const NUMBERS: usize = 8;
// What makes up for where the numbers of each depth begin and end.
const STRETCH: [i32; 12] = [4681, 2185, 1057, 520, 258, 129, 64, 32, 16, 8, 2, 0];
// The same of the numbers too large for a gain, by gain, and how far they start.
const LARGE: [[i32; 2]; 9] = [
    [-10923, -4681],
    [-14043, -6554],
    [-15292, -7399],
    [-15855, -7802],
    [-16124, -7998],
    [-16255, -8096],
    [-16320, -8144],
    [-16352, -8168],
    [-16368, -8180],
];
const LARGE_FROM: [[i32; 2]; 9] = [
    [-5461, -1170],
    [-11703, -4915],
    [-14199, -6606],
    [-15327, -7412],
    [-15864, -7805],
    [-16126, -7999],
    [-16255, -8096],
    [-16320, -8144],
    [-16352, -8168],
];

/// The lines of block `at` of a channel read by `read`.
pub(super) fn show(channel: &mut Channel, at: usize) {
    const WHOLE: f32 = 1.0 / 8_388_608.0;
    channel.lines.fill(0.0);
    let span = channel.span.clone();
    let lines = channel.lines[span.clone()]
        .iter_mut()
        .zip(&channel.together[span.clone()]);
    for ((line, together), exponent) in lines.zip(&channel.exponents[span]) {
        *line = together[at] as f32 * WHOLE * HALVED[usize::from(*exponent)];
    }
}

/// Reads all six blocks of each line of a channel.
pub(super) fn read(bits: &mut Bits<'_>, channel: &mut Channel, noise: &mut Noise) {
    let span = channel.span.clone();
    let depths = &channel.allocation.depths[span.clone()];
    let mode = bits.take(2);
    let mut gains = gains(bits, depths, mode).into_iter();
    for (together, depth) in channel.together[span].iter_mut().zip(depths) {
        let depth = usize::from(*depth);
        let numbers = match depth {
            0 => [(); 6].map(|()| (noise.next() * (4_194_304.0 / Noise::LOUDEST)) as i32),
            1..NUMBERS => vector(depth, bits.take(WIDTHS[depth]) as usize),
            _ => {
                let gain = if has_gain(depth, mode) {
                    gains.next().unwrap_or(0)
                } else {
                    0
                };
                [(); 6].map(|()| number(bits, depth, gain))
            }
        };
        *together = blocks(numbers);
    }
}

fn has_gain(depth: usize, mode: u32) -> bool {
    let end = if mode < 2 { 12 } else { 17 };
    mode != 0 && (NUMBERS..end).contains(&depth)
}

// The gains of a channel, before its lines: 0, or one or two halvings.
fn gains(bits: &mut Bits<'_>, depths: &[u8], mode: u32) -> Vec<usize> {
    let count = depths
        .iter()
        .filter(|depth| has_gain(usize::from(**depth), mode))
        .count();
    if mode < 3 {
        return (0..count)
            .map(|_| (bits.take(1) << (mode - 1)) as usize)
            .collect();
    }
    let threes = (0..count.div_ceil(3)).flat_map(|_| {
        let three = bits.take(5).min(26) as usize;
        [three / 9, three / 3 % 3, three % 3]
    });
    threes.collect()
}

fn vector(depth: usize, at: usize) -> [i32; 6] {
    let vector = match depth {
        1 => &VECTORS1[at],
        2 => &VECTORS2[at],
        3 => &VECTORS3[at],
        4 => &VECTORS4[at],
        5 => &VECTORS5[at],
        6 => &VECTORS6[at],
        _ => &VECTORS7[at],
    };
    vector.map(|number| i32::from(number) * 256)
}

fn number(bits: &mut Bits<'_>, depth: usize, gain: usize) -> i32 {
    let stretched = |number: i32, by: i32| ((i64::from(by) * i64::from(number)) >> 15) as i32;
    let width = WIDTHS[depth];
    let depth = depth - NUMBERS;
    let number = bits.signed(width - gain);
    if gain == 0 {
        let number = number << (24 - width);
        return number + stretched(number, STRETCH[depth]);
    }
    if number != -(1 << (width - gain - 1)) {
        return number << (24 - width);
    }
    let width = width + gain - 2;
    let large = bits.signed(width) << (24 - width);
    let from = if large >= 0 {
        1 << (23 - gain)
    } else {
        LARGE_FROM[depth][gain - 1] * 256
    };
    large + from + stretched(large, LARGE[depth][gain - 1])
}

// The six blocks out of six numbers, by the cosine transform of six lines.
fn blocks(numbers: [i32; 6]) -> [i32; 6] {
    let times = |number: i32, by: i64| ((i64::from(number) * by) >> 23) as i32;
    let [first, second, third, fourth, fifth, sixth] = numbers;
    let turned = times(fifth, 11_863_283);
    let (even, middle) = (first + (turned >> 1), first - turned);
    let apart = times(third, 10_273_905);
    let (early, late) = (even + apart, even - apart);
    let shared = times(second + sixth, 3_070_444);
    let (outer, inner) = (shared + second + fourth, shared + sixth - fourth);
    let odd = second - fourth - sixth;
    [
        early + outer,
        middle + odd,
        late + inner,
        late - inner,
        middle - odd,
        early - outer,
    ]
}

#[cfg(test)]
mod tests;
