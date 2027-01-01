use super::tables::{
    BOOK1, BOOK2, BOOK3, BOOK4, BOOK5, BOOK6, BOOK7, BOOK8, BOOK9, BOOK10, BOOK11, STEPS,
};
use crate::writer::Writer;

mod codes;
mod read;

pub(super) use codes::Codes;
pub(super) use read::{read, read_change};

/// How many books there are, the one for silence included.
pub(super) const COUNT: usize = 12;
/// The book whose last code stands for any number from there on.
const OPEN: usize = 11;
const MOST: u32 = 16;

/// A table of codes, each for a few lines at once.
struct Book {
    codes: &'static [(u8, u32)],
    /// How many lines a code stands for.
    lines: usize,
    base: u32,
    /// Where zero is in a book whose codes hold the signs. In the others they
    /// follow the code.
    zero: Option<i32>,
}

static BOOKS: [Book; COUNT - 1] = [
    signed(&BOOK1, 4, 3),
    signed(&BOOK2, 4, 3),
    unsigned(&BOOK3, 4, 3),
    unsigned(&BOOK4, 4, 3),
    signed(&BOOK5, 2, 9),
    signed(&BOOK6, 2, 9),
    unsigned(&BOOK7, 2, 8),
    unsigned(&BOOK8, 2, 8),
    unsigned(&BOOK9, 2, 13),
    unsigned(&BOOK10, 2, 13),
    unsigned(&BOOK11, 2, 17),
];

const fn signed(codes: &'static [(u8, u32)], lines: usize, base: u32) -> Book {
    Book {
        codes,
        lines,
        base,
        zero: Some(base as i32 / 2),
    }
}

const fn unsigned(codes: &'static [(u8, u32)], lines: usize, base: u32) -> Book {
    Book {
        codes,
        lines,
        base,
        zero: None,
    }
}

impl Book {
    #[inline(always)]
    fn code(&self, lines: &[i32]) -> (u8, u32) {
        let place = lines.iter().fold(0, |place, line| {
            let digit = match self.zero {
                Some(zero) => (line + zero) as u32,
                None => line.unsigned_abs().min(MOST),
            };
            place * self.base + digit
        });
        self.codes[place as usize]
    }

    #[inline(always)]
    fn cost<const LINES: usize>(&self, lines: &[i32]) -> u32 {
        let (runs, _) = lines.as_chunks::<LINES>();
        let codes: u32 = runs.iter().map(|run| u32::from(self.code(run).0)).sum();
        match self.zero {
            Some(_) => codes,
            None => codes + lines.iter().map(|line| u32::from(*line != 0)).sum::<u32>(),
        }
    }
}

/// How many bits `lines` take in `book`, one that has a code for all of them.
#[inline]
pub(super) fn cost(lines: &[i32], book: usize) -> u32 {
    let codes = &BOOKS[book - 1];
    let bits = if codes.lines == 4 {
        codes.cost::<4>(lines)
    } else {
        codes.cost::<2>(lines)
    };
    if book < OPEN {
        return bits;
    }
    bits + lines
        .iter()
        .map(|line| beyond(line.unsigned_abs()))
        .sum::<u32>()
}

// How many more bits a line takes that has no code of its own.
fn beyond(line: u32) -> u32 {
    if line < MOST { 0 } else { 2 * line.ilog2() - 3 }
}

pub(super) fn write(out: &mut Writer, lines: &[i32], book: usize) {
    let codes = &BOOKS[book - 1];
    for lines in lines.chunks_exact(codes.lines) {
        let (width, code) = codes.code(lines);
        let (code, width) = match codes.zero {
            Some(_) => (code, u32::from(width)),
            None => signs(lines, (code, u32::from(width))),
        };
        out.put(code, width);
        if book == OPEN {
            lines
                .iter()
                .for_each(|line| write_beyond(out, line.unsigned_abs()));
        }
    }
}

// `code` with the signs of `lines` after it, a zero having none.
#[inline(always)]
fn signs(lines: &[i32], code: (u32, u32)) -> (u32, u32) {
    lines.iter().fold(code, |(code, width), line| {
        let has_sign = u32::from(*line != 0);
        (code << has_sign | u32::from(*line < 0), width + has_sign)
    })
}

fn write_beyond(out: &mut Writer, line: u32) {
    if line >= MOST {
        let width = line.ilog2();
        out.put((1 << (width - 3)) - 2, width - 3);
        out.put(line & ((1 << width) - 1), width);
    }
}

/// The first book with a code for lines up to `most`.
pub(super) fn least(most: i32) -> usize {
    match most {
        0 => 0,
        1 => 1,
        2 => 3,
        3..=4 => 5,
        5..=7 => 7,
        8..=12 => 9,
        _ => OPEN,
    }
}

/// How a change of step is written, `change` being at most 60 either way.
pub(super) fn write_change(out: &mut Writer, change: i32) {
    let (width, code) = STEPS[(change + 60) as usize];
    out.put(code, u32::from(width));
}

#[cfg(test)]
mod tests;
