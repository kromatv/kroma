use super::bands::{Cell, Layout, MOST};
use super::books;
use super::hearing::Heard;
use super::part::write_shape;
use super::sections::Sections;
use super::window::Window;
use super::{LINES, SHORT};
use crate::writer::Writer;

// The step at which a line is coded as it is.
const WHOLE: i32 = 100;
const FURTHEST: i32 = 60;
const LARGEST: f32 = 8190.0;
// Where a line is rounded up, which spends fewer bits than at one half.
const ROUNDS: f32 = 0.4054;
// A line is coded by its power 3/4: what the noise of a step then comes to.
const STEPS_PER_DECADE: f32 = 8.8585;
const NOISE: f32 = 6.75;

/// One channel of a frame, its lines made into whole numbers.
pub(super) struct Channel {
    lines: Vec<i32>,
    values: Vec<f32>,
    powers: Vec<f32>,
    starts: [usize; MOST + 1],
    steps: [i32; MOST],
    books: [usize; MOST],
}

impl Default for Channel {
    fn default() -> Self {
        Self {
            lines: vec![0; LINES],
            values: vec![0.0; LINES],
            powers: vec![0.0; LINES],
            starts: [0; MOST + 1],
            steps: [0; MOST],
            books: [0; MOST],
        }
    }
}

impl Channel {
    /// Makes the lines of `channel` as coarse as may go unheard.
    #[inline(always)]
    pub(super) fn quantize(
        &mut self,
        channel: usize,
        lines: [&[f32]; 2],
        (heard, layout): (&Heard, &Layout<'_>),
    ) {
        for cell in layout.cells() {
            let at = cell.index;
            let from = self.starts[at];
            self.starts[at + 1] = from + cell.lines();
            if heard.energy[channel][at] <= heard.allowed[channel][at] {
                self.lines[from..from + cell.lines()].fill(0);
                self.books[at] = 0;
                continue;
            }
            let values = &mut self.values[..cell.lines()];
            match (heard.is_middle[at], channel) {
                (false, _) => gather(values, &cell, lines[channel]),
                (true, 0) => gather_mixed(values, &cell, (lines, 0.5)),
                (true, _) => gather_mixed(values, &cell, (lines, -0.5)),
            }
            self.quantize_cell(at, heard.allowed[channel][at]);
        }
    }

    #[inline(always)]
    fn quantize_cell(&mut self, at: usize, allowed: f32) {
        let lines = &mut self.lines[self.starts[at]..self.starts[at + 1]];
        let powers = &mut self.powers[..lines.len()];
        let (roots, most) = raise(powers, &self.values);
        let step = step(allowed, roots, most);
        let fine = (-(step - WHOLE) as f32 * 3.0 / 16.0).exp2();
        let mut largest = 0;
        for (line, (power, value)) in lines.iter_mut().zip(powers.iter().zip(&self.values)) {
            let size = (power * fine + ROUNDS) as i32;
            largest = largest.max(size);
            *line = if value.is_sign_negative() {
                -size
            } else {
                size
            };
        }
        self.steps[at] = step;
        self.books[at] = books::least(largest);
    }

    /// `own` is the window of a channel that is alone, and says itself how its lines
    /// are shared out.
    #[inline(always)]
    pub(super) fn write(&mut self, out: &mut Writer, layout: &Layout<'_>, own: Option<Window>) {
        let count = layout.count();
        let first = self.hold_steps(count);
        let length = if layout.bands.block == SHORT { 3 } else { 5 };
        let lines = |cell: usize| &self.lines[self.starts[cell]..self.starts[cell + 1]];
        let shape = (layout.bands.spans.len(), length);
        let sections = Sections::choose(&self.books[..count], shape, lines);
        out.put(first as u32, 8);
        if let Some(window) = own {
            write_shape(out, window, layout);
        }
        sections.write(out, count);
        let mut last = first;
        for cell in (0..count).filter(|cell| sections.book(*cell) > 0) {
            let step = if self.books[cell] > 0 {
                self.steps[cell]
            } else {
                last
            };
            books::write_change(out, step - last);
            last = step;
        }
        const NOTHING_MORE: u32 = 3;
        out.put(0, NOTHING_MORE);
        for cell in (0..count).filter(|cell| sections.book(*cell) > 0) {
            books::write(out, lines(cell), sections.book(cell));
        }
    }

    // Keeps each step within reach of the one before, and tells the first.
    fn hold_steps(&mut self, count: usize) -> i32 {
        let mut last = None;
        let mut first = WHOLE;
        let heard = self.steps[..count]
            .iter_mut()
            .zip(&self.books)
            .filter(|(_, book)| **book > 0);
        for (step, _) in heard {
            match last {
                Some(last) => *step = (*step).clamp(last - FURTHEST, last + FURTHEST),
                None => first = *step,
            }
            last = Some(*step);
        }
        first
    }
}

#[inline(always)]
fn gather(values: &mut [f32], cell: &Cell, lines: &[f32]) {
    for (values, lines) in values.chunks_exact_mut(cell.width).zip(cell.of(lines)) {
        values.copy_from_slice(lines);
    }
}

#[inline(always)]
fn gather_mixed(values: &mut [f32], cell: &Cell, (lines, other): ([&[f32]; 2], f32)) {
    let sides = cell.of(lines[0]).zip(cell.of(lines[1]));
    for (values, (left, right)) in values.chunks_exact_mut(cell.width).zip(sides) {
        for (value, (left, right)) in values.iter_mut().zip(left.iter().zip(right)) {
            *value = 0.5 * left + other * right;
        }
    }
}

// The power 3/4 of each value, with the sum of their roots and the largest.
#[inline(always)]
fn raise(powers: &mut [f32], values: &[f32]) -> (f32, f32) {
    let (mut roots, mut most) = ([0f32; 4], [0f32; 4]);
    let runs = powers
        .as_chunks_mut::<4>()
        .0
        .iter_mut()
        .zip(values.as_chunks::<4>().0);
    for (powers, values) in runs {
        for at in 0..4 {
            let size = values[at].abs();
            let root = size.sqrt();
            roots[at] += root;
            powers[at] = (size * root).sqrt();
            most[at] = if powers[at] > most[at] {
                powers[at]
            } else {
                most[at]
            };
        }
    }
    let sum = roots.iter().fold(0.0, |sum, root| sum + root);
    (sum, most.into_iter().fold(0.0, f32::max))
}

#[inline(always)]
fn step(allowed: f32, roots: f32, most: f32) -> i32 {
    let coarse = STEPS_PER_DECADE * (NOISE * allowed / roots.max(1e-9)).log10();
    let least = (16.0 / 3.0 * (most / LARGEST).max(1e-9).log2()).ceil() as i32;
    let step = (WHOLE as f32 + coarse).floor() as i32;
    step.max(WHOLE + least).clamp(0, 255)
}
