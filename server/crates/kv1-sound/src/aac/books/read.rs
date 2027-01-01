use std::sync::LazyLock;

use super::{BOOKS, Book, COUNT, MOST, OPEN};
use crate::aac::tables::STEPS;
use crate::bits::Bits;

const LONGEST: usize = 19;
/// How many bits tell most codes at once.
const NEAR: usize = 9;
const MOST_LINES: usize = 4;

static READINGS: LazyLock<[Reading; COUNT - 1]> =
    LazyLock::new(|| BOOKS.each_ref().map(Reading::of));
static CHANGES: LazyLock<Codes> = LazyLock::new(|| Codes::of(&STEPS));

/// How long a code is, and its place in the table of the standard.
#[derive(Clone, Copy)]
struct Code {
    width: u8,
    place: u16,
}

/// A table of codes, by what the bits ahead begin with.
struct Codes {
    /// The code that the next few bits begin with, where it is no longer than they are.
    near: Vec<Option<Code>>,
    /// All of them in their order, each as the first of the numbers that begin with it.
    from: Vec<u32>,
    held: Vec<Code>,
}

/// A book as it is read.
struct Reading {
    codes: Codes,
    /// The lines each code stands for, its signs aside where they follow it.
    lines: Vec<[i32; MOST_LINES]>,
    is_signed: bool,
}

impl Codes {
    fn of(codes: &[(u8, u32)]) -> Self {
        let mut all: Vec<(u32, Code)> = (0..)
            .zip(codes)
            .map(|(place, (width, code))| {
                let from = code << (LONGEST - usize::from(*width));
                (
                    from,
                    Code {
                        width: *width,
                        place,
                    },
                )
            })
            .collect();
        all.sort_unstable_by_key(|(from, _)| *from);
        let (from, held): (Vec<_>, Vec<_>) = all.into_iter().unzip();
        let near = (0..1 << NEAR).map(|ahead| at_once(&from, &held, ahead));
        Self {
            near: near.collect(),
            from,
            held,
        }
    }

    #[inline(always)]
    fn next(&self, bits: &mut Bits<'_>) -> usize {
        let ahead = bits.peek(LONGEST);
        let near = self.near[(ahead >> (LONGEST - NEAR)) as usize];
        let code = near.unwrap_or_else(|| begun(&self.from, &self.held, ahead));
        bits.skip(code.width.into());
        code.place.into()
    }
}

// The code that `ahead` begins with.
fn begun(from: &[u32], held: &[Code], ahead: u32) -> Code {
    let after = from.partition_point(|from| *from <= ahead);
    held[after - 1]
}

// The same where the next few bits tell it.
fn at_once(from: &[u32], held: &[Code], near: u32) -> Option<Code> {
    let code = begun(from, held, near << (LONGEST - NEAR));
    (usize::from(code.width) <= NEAR).then_some(code)
}

impl Reading {
    fn of(book: &Book) -> Self {
        let places = 0..book.codes.len() as i32;
        Self {
            codes: Codes::of(book.codes),
            lines: places.map(|place| book.set_apart(place)).collect(),
            is_signed: book.zero.is_some(),
        }
    }

    #[inline(always)]
    fn read<const LINES: usize>(&self, bits: &mut Bits<'_>, lines: &mut [i32]) {
        for lines in lines.as_chunks_mut::<LINES>().0 {
            let place = self.codes.next(bits);
            lines.copy_from_slice(&self.lines[place][..LINES]);
            if !self.is_signed {
                sign(bits, lines);
            }
        }
    }
}

/// Reads `lines` as `book` codes them.
pub(in crate::aac) fn read(bits: &mut Bits<'_>, lines: &mut [i32], book: usize) {
    let reading = &READINGS[book - 1];
    if book == OPEN {
        for lines in lines.as_chunks_mut::<2>().0 {
            reading.read::<2>(bits, lines);
            lines
                .iter_mut()
                .for_each(|line| *line = opened(bits, *line));
        }
    } else if BOOKS[book - 1].lines == MOST_LINES {
        reading.read::<MOST_LINES>(bits, lines);
    } else {
        reading.read::<2>(bits, lines);
    }
}

/// How much the step changes from one band to the next.
pub(in crate::aac) fn read_change(bits: &mut Bits<'_>) -> i32 {
    const NONE: i32 = 60;
    CHANGES.next(bits) as i32 - NONE
}

impl Book {
    // The lines the code at `place` stands for.
    fn set_apart(&self, mut place: i32) -> [i32; MOST_LINES] {
        let base = self.base as i32;
        let mut lines = [0; MOST_LINES];
        for line in lines[..self.lines].iter_mut().rev() {
            *line = place % base - self.zero.unwrap_or(0);
            place /= base;
        }
        lines
    }
}

// A bit for each line that is not zero says which are below it.
#[inline(always)]
fn sign<const LINES: usize>(bits: &mut Bits<'_>, lines: &mut [i32; LINES]) {
    let mut ahead = bits.peek(LINES) << (u32::BITS as usize - LINES);
    for line in lines {
        let is_told = u32::from(*line != 0);
        let below = -((ahead >> (u32::BITS - 1) & is_told).cast_signed());
        *line = (*line ^ below) - below;
        ahead <<= is_told;
        bits.skip(is_told as usize);
    }
}

#[inline(always)]
fn opened(bits: &mut Bits<'_>, line: i32) -> i32 {
    const LEAST: usize = 4;
    const WIDER: usize = 8;
    if line.unsigned_abs() < MOST {
        return line;
    }
    let wider = (0..=WIDER).find(|_| !bits.flag()).unwrap_or(WIDER);
    let width = LEAST + wider;
    line.signum() * (1 << width | bits.take(width) as i32)
}

#[cfg(test)]
mod tests;
