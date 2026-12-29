//! What a frame says of itself before its sound, and the checks after it.

use super::BASS;
use crate::check::check;
use crate::writer::Writer;

/// 640 kb/s at 48 kHz.
const SIZE: usize = 2560;
const SIZE_CODE: u32 = 36;
/// Where the first check ends: the first two blocks are read before the rest is
/// there.
const FIRST_PART: usize = SIZE / 8 * 5;
const CHECK: usize = 16;

/// What is told besides exponents and lines.
const HEAD: u32 = 69;
const SAID_FIRST: u32 = 87;
const SAID: u32 = 27;
const TAIL: u32 = 18;

/// How many bits the exponents and the lines may take, in all blocks and in the
/// first two.
pub(super) const ROOM: u32 = 8 * SIZE as u32 - HEAD - SAID_FIRST - 5 * SAID - TAIL;
pub(super) const ROOM_AT_FIRST: u32 = 8 * FIRST_PART as u32 - HEAD - SAID_FIRST - SAID;

/// How many decibels under the loudest speech is, which a receiver plays 31 under
/// it whatever it is told.
#[derive(Clone, Copy)]
pub(super) struct Speech(u32);

impl Speech {
    pub(super) fn of(speech: Option<f64>) -> Self {
        const PLAYED_AS_IT_IS: f64 = 31.0;
        const LOUDEST: f64 = 10.0;
        let under = speech.map_or(PLAYED_AS_IT_IS, |speech| -speech.round());
        Self(under.clamp(LOUDEST, PLAYED_AS_IT_IS) as u32)
    }
}

pub(super) fn open(writer: &mut Writer, speech: Speech) {
    const SYNC: u32 = 0x0B77;
    const VERSION: u32 = 8;
    const ALL_AND_A_BASS: u32 = 7;
    writer.put(SYNC, 16);
    writer.put(0, 16);
    writer.put(SIZE_CODE, 8);
    writer.put(VERSION, 5);
    writer.put(ALL_AND_A_BASS, 6);
    // The middle at -3 dB and those around at -3 dB where they go into two.
    writer.put(0, 4);
    writer.flag(true);
    writer.put(speech.0, 5);
    // Nothing of a gain, a language or a room. An original, not protected, with
    // no time in it and nothing added.
    writer.put(0b0000_1000, 8);
}

/// What a block says before its exponents: long, with noise where a line has no
/// bits, as loud as it is, and with no channel sharing the lines of another.
pub(super) fn begin(writer: &mut Writer, block: usize) {
    writer.put(0, BASS as u32);
    writer.put((1 << BASS) - 1, BASS as u32);
    writer.flag(false);
    writer.flag(block == 0);
    if block == 0 {
        writer.flag(false);
    }
}

pub(super) fn close(writer: &mut Writer) {
    writer.close();
    writer.lengthen(SIZE);
    let frame = writer.bytes_mut();
    let first = times(check(&frame[4..FIRST_PART]), BEFORE_FIRST_PART);
    frame[2..4].copy_from_slice(&first.to_be_bytes());
    // The last bit before the check has no meaning, and is there for the check
    // never to look like the start of a frame.
    let mut last = check(&frame[2..SIZE - 2]);
    if last.to_be_bytes() == [0x0B, 0x77] {
        frame[SIZE - 3] ^= 1;
        last = check(&frame[2..SIZE - 2]);
    }
    frame[SIZE - 2..].copy_from_slice(&last.to_be_bytes());
}

// What the check of the first part is multiplied by to come before it.
const BEFORE_FIRST_PART: u16 = before(8 * (FIRST_PART - 4) + CHECK);

const fn before(bits: usize) -> u16 {
    const POLYNOMIAL: u32 = 0x1_8005;
    let mut number = 1u32;
    let mut at = 0;
    while at < bits {
        number = (number ^ ((number & 1) * POLYNOMIAL)) >> 1;
        at += 1;
    }
    number as u16
}

// The product of two checks, which are numbers without carries.
fn times(one: u16, other: u16) -> u16 {
    const POLYNOMIAL: u16 = 0x8005;
    (0..CHECK).rev().fold(0, |product: u16, bit| {
        let doubled = (product << 1) ^ ((product >> 15) * POLYNOMIAL);
        doubled ^ (((other >> bit) & 1) * one)
    })
}

#[cfg(test)]
mod tests;
