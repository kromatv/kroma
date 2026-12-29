use std::sync::LazyLock;

use super::codes::{self, Codes};
use crate::bits::Bits;

const LONGEST: usize = 16;
/// How many bits are looked up at once. The few longer codes take a second look.
const SHORT: usize = 9;
const LEFT: usize = LONGEST - SHORT;

pub(super) struct Books {
    pub(super) depths: [Book; 5],
    pub(super) changes: [Book; 4],
    pub(super) scales: [Book; 5],
    samples: Vec<Book>,
}

/// A code book, looked up by the bits that come next.
pub(super) struct Book {
    entries: Vec<Entry>,
}

#[derive(Clone, Copy, Default)]
struct Entry {
    /// What the code stands for, or where to look for the longer ones.
    what: i16,
    bits: u8,
}

/// All of them, made once.
pub(super) fn books() -> &'static Books {
    static BOOKS: LazyLock<Books> = LazyLock::new(|| Books {
        depths: codes::DEPTHS.map(Book::of),
        changes: codes::CHANGES.map(Book::of),
        scales: codes::SCALES.map(Book::of),
        samples: codes::SAMPLES
            .into_iter()
            .chain(codes::FINER)
            .map(Book::of)
            .collect(),
    });
    &BOOKS
}

impl Books {
    /// The book of samples `depth` deep that a stream chose, if it chose one.
    pub(super) fn samples(&self, depth: usize, choice: usize) -> Option<&Book> {
        const FIRST: [usize; 11] = [0, 1, 4, 7, 10, 13, 20, 27, 34, 41, 48];
        let books = self
            .samples
            .get(*FIRST.get(depth.wrapping_sub(1))?..*FIRST.get(depth)?)?;
        books.get(choice)
    }
}

impl Book {
    fn of((values, lengths): Codes) -> Self {
        let mut entries = vec![Entry::default(); 1 << SHORT];
        let mut code = 0;
        for (what, bits) in values.iter().zip(lengths) {
            let (what, spread) = (i16::from(*what), 1 << (LONGEST - usize::from(*bits)));
            let entry = Entry { what, bits: *bits };
            if usize::from(*bits) <= SHORT {
                entries[code >> LEFT..(code + spread) >> LEFT].fill(entry);
            } else {
                let further = further(&mut entries, code >> LEFT) + code % (1 << LEFT);
                entries[further..further + spread].fill(entry);
            }
            code += spread;
        }
        Self { entries }
    }

    #[inline(always)]
    pub(super) fn read(&self, bits: &mut Bits<'_>) -> i32 {
        let next = bits.peek(LONGEST) as usize;
        let mut entry = self.entries[next >> LEFT];
        if usize::from(entry.bits) > SHORT {
            entry = self.entries[entry.what as usize + next % (1 << LEFT)];
        }
        bits.skip(usize::from(entry.bits));
        i32::from(entry.what)
    }
}

// Where the codes that begin with `first` are looked up a second time.
fn further(entries: &mut Vec<Entry>, first: usize) -> usize {
    if entries[first].bits == 0 {
        entries[first] = Entry {
            what: entries.len() as i16,
            bits: LONGEST as u8,
        };
        entries.resize(entries.len() + (1 << LEFT), Entry::default());
    }
    entries[first].what as usize
}

#[cfg(test)]
mod tests;
