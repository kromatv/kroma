use std::ops::RangeInclusive;
use std::sync::LazyLock;

use super::ruler::Ruler;
use super::shape::{Cell, Shape};
use super::shaping::{Filter, filters};
use crate::aac::{LINES, books};
use crate::bits::Bits;

const SILENT: u8 = 0;
const RESERVED: u8 = 12;
/// What a band of noise is told by in place of a book.
pub(super) const NOISE: u8 = 13;
/// What a band that is the one of the left is told by: the other way round, or as it
/// is.
pub(super) const TURNED: u8 = 14;
pub(super) const ALIKE: u8 = 15;

const LARGEST: usize = 8191;

static POWERS: LazyLock<Vec<f32>> = LazyLock::new(|| {
    (0..=LARGEST)
        .map(|size| (size as f32).powf(4.0 / 3.0))
        .collect()
});

/// What a frame holds of one channel.
pub(super) struct Channel {
    pub(super) shape: Shape,
    /// How each cell is coded, and how loud it is.
    pub(super) told: Vec<(u8, i32)>,
    pub(super) lines: Vec<f32>,
    pub(super) filters: Vec<Filter>,
}

impl Channel {
    /// Undoes how its noise was shaped in time.
    pub(super) fn filter(&mut self) {
        let filters = self.filters.iter();
        filters.for_each(|filter| filter.run(&mut self.lines));
    }

    /// Reads one that is shared out by `shape`, or says so itself. `None` where it is
    /// damaged or holds what low complexity does not.
    pub(super) fn read(
        bits: &mut Bits<'_>,
        shape: Option<&Shape>,
        ruler: &'static Ruler,
    ) -> Option<Self> {
        let first = bits.take(8) as i32;
        let shape = match shape {
            Some(shape) => shape.clone(),
            None => Shape::read(bits, ruler)?,
        };
        let told = sections(bits, &shape)?;
        let told = steps(bits, first, told)?;
        let pulses = some(bits, |bits| pulses(bits, &shape))?;
        let filters = some(bits, |bits| filters(bits, &shape))?;
        let has_gains = bits.flag();
        let numbers = numbers(bits, (&shape, &told), pulses)?;
        let lines = whole((&shape, &told), &numbers);
        (!has_gains).then_some(Self {
            shape,
            told,
            lines,
            filters,
        })
    }
}

// What `read` finds next, where the frame says that there is some.
fn some<T>(
    bits: &mut Bits<'_>,
    read: impl FnOnce(&mut Bits<'_>) -> Option<Vec<T>>,
) -> Option<Vec<T>> {
    if bits.flag() {
        return read(bits);
    }
    Some(Vec::new())
}

// The cells that have lines of their own.
fn heard<'a>(
    (shape, told): (&'a Shape, &'a [(u8, i32)]),
) -> impl Iterator<Item = (Cell, &'a (u8, i32))> {
    let each = shape.cells().zip(told);
    each.filter(|(_, (book, _))| (SILENT + 1..RESERVED).contains(book))
}

// How each cell is coded.
fn sections(bits: &mut Bits<'_>, shape: &Shape) -> Option<Vec<u8>> {
    let width = if shape.is_short() { 3 } else { 5 };
    let mut books = Vec::new();
    for group in 1..=shape.groups() {
        while books.len() < group * shape.bands {
            let book = bits.take(4) as u8;
            let run = run(bits, width);
            if book == RESERVED || run == 0 || books.len() + run > group * shape.bands {
                return None;
            }
            books.extend(std::iter::repeat_n(book, run));
        }
    }
    Some(books)
}

fn run(bits: &mut Bits<'_>, width: usize) -> usize {
    let goes_on = (1 << width) - 1;
    let mut all = 0;
    loop {
        let run = bits.take(width) as usize;
        all += run;
        if run < goes_on {
            return all;
        }
    }
}

// How loud the cells are, each told by how far it is from the last of its kind.
fn steps(bits: &mut Bits<'_>, first: i32, books: Vec<u8>) -> Option<Vec<(u8, i32)>> {
    const NOISE_LESS: i32 = 90;
    const NONE: i32 = 256;
    const LIKELY: RangeInclusive<i32> = -155..=255;
    let (mut step, mut side) = (first, 0);
    let mut noise = None;
    let each = books.into_iter().map(|book| {
        let loud = match book {
            SILENT => 0,
            NOISE => {
                let change = match noise {
                    Some(last) => last + books::read_change(bits),
                    None => first - NOISE_LESS + bits.take(9) as i32 - NONE,
                };
                *noise.insert(change)
            }
            TURNED | ALIKE => {
                side += books::read_change(bits);
                side
            }
            _ => {
                step += books::read_change(bits);
                step
            }
        };
        LIKELY.contains(&loud).then_some((book, loud))
    });
    each.collect()
}

// The lines that are larger than their book tells them, and by how much.
fn pulses(bits: &mut Bits<'_>, shape: &Shape) -> Option<Vec<(usize, i32)>> {
    let count = bits.take(2) + 1;
    let mut at = usize::from(*shape.edges().get(bits.take(6) as usize)?);
    let each = (0..count).map(|_| {
        at += bits.take(5) as usize;
        (at, bits.take(4) as i32)
    });
    let pulses = each.collect();
    (!shape.is_short()).then_some(pulses)
}

// The lines as they are coded, with the pulses put back on them.
fn numbers(
    bits: &mut Bits<'_>,
    cells: (&Shape, &[(u8, i32)]),
    pulses: Vec<(usize, i32)>,
) -> Option<Vec<i32>> {
    let mut numbers = vec![0; LINES];
    for (cell, (book, _)) in heard(cells) {
        for place in cell.places() {
            books::read(bits, &mut numbers[place], usize::from(*book));
        }
    }
    for (place, more) in pulses {
        let number = numbers.get_mut(place)?;
        *number += if *number > 0 { more } else { -more };
    }
    Some(numbers)
}

fn whole(cells: (&Shape, &[(u8, i32)]), numbers: &[i32]) -> Vec<f32> {
    const AS_IT_IS: i32 = 100;
    let mut lines = vec![0.0; LINES];
    for (cell, (_, step)) in heard(cells) {
        let step = ((step - AS_IT_IS) as f32 / 4.0).exp2();
        for place in cell.places() {
            for (line, number) in lines[place.clone()].iter_mut().zip(&numbers[place]) {
                let size = POWERS[(number.unsigned_abs() as usize).min(LARGEST)];
                *line = (size * step).copysign(*number as f32);
            }
        }
    }
    lines
}

#[cfg(test)]
mod tests;
