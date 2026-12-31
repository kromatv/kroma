use std::sync::LazyLock;

use super::{BOOKS, Book, COUNT, MOST, OPEN};
use crate::aac::tables::STEPS;
use crate::bits::Bits;

const LONGEST: usize = 19;

static CODES: LazyLock<[Codes; COUNT - 1]> =
    LazyLock::new(|| BOOKS.each_ref().map(|book| Codes::of(book.codes)));
static CHANGES: LazyLock<Codes> = LazyLock::new(|| Codes::of(&STEPS));

/// A table of codes in their order, each as the first of the numbers that begin
/// with it.
struct Codes {
    from: Vec<u32>,
    /// How long each is, and its place in the table of the standard.
    held: Vec<(usize, i32)>,
}

impl Codes {
    fn of(codes: &[(u8, u32)]) -> Self {
        let mut all: Vec<(u32, (usize, i32))> = (0..)
            .zip(codes)
            .map(|(place, (width, code))| {
                let width = usize::from(*width);
                (code << (LONGEST - width), (width, place))
            })
            .collect();
        all.sort_unstable();
        let (from, held) = all.into_iter().unzip();
        Self { from, held }
    }

    #[inline(always)]
    fn next(&self, bits: &mut Bits<'_>) -> i32 {
        let ahead = bits.peek(LONGEST);
        let after = self.from.partition_point(|from| *from <= ahead);
        let (width, place) = self.held[after - 1];
        bits.skip(width);
        place
    }
}

/// Reads `lines` as `book` codes them.
#[inline]
pub(in crate::aac) fn read(bits: &mut Bits<'_>, lines: &mut [i32], book: usize) {
    let (told, codes) = (&BOOKS[book - 1], &CODES[book - 1]);
    for lines in lines.chunks_exact_mut(told.lines) {
        told.set_apart(codes.next(bits), lines);
        if told.zero.is_none() {
            lines
                .iter_mut()
                .for_each(|line| *line = signed(bits, *line));
        }
        if book == OPEN {
            lines
                .iter_mut()
                .for_each(|line| *line = opened(bits, *line));
        }
    }
}

/// How much the step changes from one band to the next.
pub(in crate::aac) fn read_change(bits: &mut Bits<'_>) -> i32 {
    const NONE: i32 = 60;
    CHANGES.next(bits) - NONE
}

impl Book {
    #[inline(always)]
    fn set_apart(&self, mut place: i32, lines: &mut [i32]) {
        let base = self.base as i32;
        for line in lines.iter_mut().rev() {
            *line = place % base - self.zero.unwrap_or(0);
            place /= base;
        }
    }
}

#[inline(always)]
fn signed(bits: &mut Bits<'_>, line: i32) -> i32 {
    if line != 0 && bits.flag() {
        -line
    } else {
        line
    }
}

#[inline(always)]
fn opened(bits: &mut Bits<'_>, line: i32) -> i32 {
    const WIDTHS: std::ops::Range<usize> = 4..12;
    if line.unsigned_abs() < MOST {
        return line;
    }
    let width = WIDTHS
        .into_iter()
        .find(|_| !bits.flag())
        .unwrap_or(WIDTHS.end);
    line.signum() * (1 << width | bits.take(width) as i32)
}
