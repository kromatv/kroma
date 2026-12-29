//! Reads a frame as the standard tells it, to be compared with what was meant.

use std::collections::HashMap;

use super::super::tables::*;
use super::super::{LINES, SHORT};
use crate::bits::Bits;

type Codes = &'static [(u8, u32)];

const BOOKS: [(Codes, usize, i32, bool); 11] = [
    (&BOOK1, 4, 3, true),
    (&BOOK2, 4, 3, true),
    (&BOOK3, 4, 3, false),
    (&BOOK4, 4, 3, false),
    (&BOOK5, 2, 9, true),
    (&BOOK6, 2, 9, true),
    (&BOOK7, 2, 8, false),
    (&BOOK8, 2, 8, false),
    (&BOOK9, 2, 13, false),
    (&BOOK10, 2, 13, false),
    (&BOOK11, 2, 17, false),
];

pub(super) struct Frame {
    pub(super) window: u32,
    pub(super) is_middle: Vec<bool>,
    pub(super) lines: [Vec<f32>; 2],
}

struct Shape {
    is_short: bool,
    groups: Vec<usize>,
    edges: Vec<usize>,
}

impl Frame {
    pub(super) fn read(bytes: &[u8]) -> Self {
        let mut bits = Bits::at(bytes, 0);
        assert_eq!(
            (bits.take(3), bits.take(4), bits.take(1)),
            (1, 0, 1),
            "a pair of one shape"
        );
        let (window, shape) = Shape::read(&mut bits);
        let cells = shape.groups.len() * (shape.edges.len() - 1);
        let has_middle = bits.take(2) == 1;
        let is_middle: Vec<bool> = (0..cells).map(|_| has_middle && bits.flag()).collect();
        let mut lines = [(); 2].map(|()| shape.channel(&mut bits));
        assert_eq!(bits.take(3), 7, "the end");
        assert_eq!(
            bits.passed().div_ceil(8),
            bytes.len(),
            "nothing after the end"
        );
        let [left, right] = &mut lines;
        for (cell, _) in is_middle
            .iter()
            .enumerate()
            .filter(|(_, is_middle)| **is_middle)
        {
            for at in shape.places(cell) {
                (left[at], right[at]) = (left[at] + right[at], left[at] - right[at]);
            }
        }
        Self {
            window,
            is_middle,
            lines,
        }
    }
}

impl Shape {
    fn read(bits: &mut Bits<'_>) -> (u32, Self) {
        const SINE: u32 = 0;
        assert_eq!(bits.take(1), 0);
        let window = bits.take(2);
        assert_eq!(bits.take(1), SINE);
        let is_short = window == 2;
        let bands = bits.take(if is_short { 4 } else { 6 }) as usize;
        let mut groups = vec![1];
        if is_short {
            for _ in 0..7 {
                if bits.flag() {
                    *groups.last_mut().unwrap() += 1
                } else {
                    groups.push(1)
                }
            }
        } else {
            assert_eq!(bits.take(1), 0, "no prediction");
        }
        let edges: &[u16] = if is_short { &SHORT_BANDS } else { &LONG_BANDS };
        let edges = edges[..=bands]
            .iter()
            .map(|edge| usize::from(*edge))
            .collect();
        (
            window,
            Self {
                is_short,
                groups,
                edges,
            },
        )
    }

    // Where the lines of a cell are in the frame, as they are written.
    fn places(&self, cell: usize) -> Vec<usize> {
        let bands = self.edges.len() - 1;
        let (group, band) = (cell / bands, cell % bands);
        let first: usize = self.groups[..group].iter().sum();
        let blocks = first..first + self.groups[group];
        let band = self.edges[band]..self.edges[band + 1];
        blocks
            .flat_map(|block| band.clone().map(move |line| block * SHORT + line))
            .collect()
    }

    fn channel(&self, bits: &mut Bits<'_>) -> Vec<f32> {
        let first = bits.take(8) as i32;
        let books = self.books(bits);
        let mut step = first;
        let steps: Vec<i32> = books
            .iter()
            .map(|book| {
                step += if *book > 0 {
                    code(bits, &STEPS) as i32 - 60
                } else {
                    0
                };
                step
            })
            .collect();
        assert_eq!(bits.take(3), 0, "no pulse, no shaping, no gain");
        let mut lines = vec![0.0; LINES];
        for (cell, (book, step)) in books
            .iter()
            .zip(steps)
            .enumerate()
            .filter(|(_, of)| *of.0 > 0)
        {
            let places = self.places(cell);
            let whole = 2f32.powf((step - 100) as f32 / 4.0);
            let (codes, together, base, is_signed) = BOOKS[*book - 1];
            for places in places.chunks(together) {
                let numbers = numbers(bits, (codes, together), (base, is_signed));
                for (place, number) in places.iter().zip(numbers) {
                    let size = number.unsigned_abs() as f32;
                    lines[*place] = size.powf(4.0 / 3.0) * whole * number.signum() as f32;
                }
            }
        }
        lines
    }

    fn books(&self, bits: &mut Bits<'_>) -> Vec<usize> {
        let width = if self.is_short { 3 } else { 5 };
        let bands = self.edges.len() - 1;
        let mut books = Vec::new();
        for group in 1..=self.groups.len() {
            while books.len() < group * bands {
                let book = bits.take(4) as usize;
                loop {
                    let run = bits.take(width) as usize;
                    books.extend(std::iter::repeat_n(book, run));
                    if run < (1 << width) - 1 {
                        break;
                    }
                }
            }
            assert_eq!(books.len(), group * bands, "no run goes past its group");
        }
        books
    }
}

fn numbers(
    bits: &mut Bits<'_>,
    (codes, together): (Codes, usize),
    (base, is_signed): (i32, bool),
) -> Vec<i32> {
    let place = code(bits, codes) as i32;
    let digits = (0..together as u32)
        .rev()
        .map(|digit| place / base.pow(digit) % base);
    if is_signed {
        return digits.map(|digit| digit - base / 2).collect();
    }
    let signed: Vec<i32> = digits
        .map(|digit| {
            if digit > 0 && bits.flag() {
                -digit
            } else {
                digit
            }
        })
        .collect();
    let open = |number: i32| {
        if base == 17 && number.abs() == 16 {
            beyond(bits) * number.signum()
        } else {
            number
        }
    };
    signed.into_iter().map(open).collect()
}

fn beyond(bits: &mut Bits<'_>) -> i32 {
    let mut width = 4;
    while bits.flag() {
        width += 1;
    }
    (1 << width) + bits.take(width) as i32
}

fn code(bits: &mut Bits<'_>, codes: &[(u8, u32)]) -> usize {
    let places: HashMap<_, _> = codes
        .iter()
        .enumerate()
        .map(|(at, code)| (*code, at))
        .collect();
    let mut read = 0;
    for width in 1..=19 {
        read = read << 1 | bits.take(1);
        if let Some(place) = places.get(&(width, read)) {
            return *place;
        }
    }
    panic!("no code begins so");
}
