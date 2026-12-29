//! How many times each line is halved, and how that is told.

use super::super::channel::LINES;
use super::{BASS, Voice, WIDTH};
use crate::writer::Writer;

const MOST: u8 = 24;
/// The first one is told as it is, in four bits.
const MOST_FIRST: u8 = 15;
/// How far one may be from the one before.
const STEEPEST: u8 = 2;

pub(super) type Exponents = [u8; LINES];

/// Reads how many times each line is halved without a bit of it being lost.
pub(super) fn measure(voice: &mut Voice) {
    let blocks = voice.exponents.iter_mut().zip(&voice.lines);
    for (exponents, lines) in blocks {
        for (exponent, line) in exponents.iter_mut().zip(lines) {
            const WHOLE: i32 = 126;
            let power = (line.abs().to_bits() >> 23) as i32;
            *exponent = (WHOLE - power).clamp(0, i32::from(MOST)) as u8;
        }
    }
}

/// Keeps of `held` what is louder in `other`.
#[inline(always)]
pub(super) fn louder(held: &mut Exponents, other: &Exponents) {
    let lines = held.iter_mut().zip(other);
    lines.for_each(|(held, other)| *held = (*held).min(*other));
}

/// Gives the first block of each run the exponents that are told for all of it.
pub(super) fn share(voice: &mut Voice) {
    for (block, first) in voice.runs().into_iter().enumerate() {
        if first != block {
            let (runs, others) = voice.exponents.split_at_mut(block);
            louder(&mut runs[first], &others[0]);
        }
    }
    let end = voice.end;
    for (exponents, strategy) in voice.exponents.iter_mut().zip(voice.strategies) {
        if strategy != 0 {
            level(&mut exponents[..end], 1 << (strategy - 1));
        }
    }
}

// Has each `apart` lines after the first alike, and none too far from the next.
fn level(exponents: &mut [u8], apart: usize) {
    let Some((first, rest)) = exponents.split_first_mut() else {
        return;
    };
    let mut before = (*first).min(MOST_FIRST);
    for alike in rest.chunks_mut(apart) {
        let loudest = alike.iter().copied().min().unwrap_or(MOST);
        before = loudest.min(before + STEEPEST);
        alike.fill(before);
    }
    for alike in rest.chunks_mut(apart).rev() {
        before = alike[0].min(before + STEEPEST);
        alike.fill(before);
    }
    *first = (*first).min(MOST_FIRST).min(before + STEEPEST);
}

/// How many bits it takes to tell the exponents of a channel once.
pub(super) fn cost(strategy: u8, is_bass: bool) -> u32 {
    if is_bass {
        return 4 + 2 * 7;
    }
    4 + 7 * groups(strategy) as u32 + 2 + 6
}

fn groups(strategy: u8) -> usize {
    let each = 1 << (strategy - 1);
    (super::WIDEST + 3 * each - 4) / (3 * each)
}

pub(super) fn write(writer: &mut Writer, voices: &[Voice], block: usize) {
    let (full, bass) = voices.split_at(BASS);
    for voice in full {
        writer.put(u32::from(voice.strategies[block]), 2);
    }
    for voice in bass {
        writer.flag(voice.strategies[block] != 0);
    }
    for _ in full.iter().filter(|voice| voice.strategies[block] != 0) {
        writer.put(WIDTH, 6);
    }
    for voice in full.iter().filter(|voice| voice.strategies[block] != 0) {
        put(writer, voice, (block, groups(voice.strategies[block])));
        writer.put(0, 2);
    }
    for voice in bass.iter().filter(|voice| voice.strategies[block] != 0) {
        put(writer, voice, (block, 2));
    }
}

// The first one, then three changes in each number.
fn put(writer: &mut Writer, voice: &Voice, (block, groups): (usize, usize)) {
    let exponents = &voice.exponents[block];
    let each = 1 << (voice.strategies[block] - 1);
    let mut before = exponents[0];
    writer.put(u32::from(before), 4);
    let mut told = exponents[1..].iter().step_by(each);
    for _ in 0..groups {
        let three = (0..3).fold(0, |number, _| {
            let next = told.next().copied().unwrap_or(before);
            let change = next + STEEPEST - before;
            before = next;
            number * 5 + u32::from(change)
        });
        writer.put(three, 7);
    }
}
