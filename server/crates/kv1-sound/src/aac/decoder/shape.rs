use std::iter::once;
use std::ops::Range;

use super::ruler::Ruler;
use crate::aac::window::Window;
use crate::aac::{LINES, SHORT};
use crate::bits::Bits;

const BLOCKS: usize = LINES / SHORT;

/// How the lines of a channel are shared out, and what its samples were cut with.
#[derive(Clone)]
pub(super) struct Shape {
    pub(super) window: Window,
    /// Whether what comes after its middle was cut by a Kaiser slope, and not by a
    /// sine.
    pub(super) is_kaiser: bool,
    /// How many bands of each group are told. Nothing is heard in the others.
    pub(super) bands: usize,
    groups: Vec<Range<usize>>,
    ruler: &'static Ruler,
}

/// One band of one group: the blocks it is in, and its lines in each.
pub(super) struct Cell {
    blocks: Range<usize>,
    lines: Range<usize>,
}

fn window(bits: &mut Bits<'_>) -> Window {
    match bits.take(2) {
        0 => Window::Long,
        1 => Window::Start,
        2 => Window::Short,
        _ => Window::Stop,
    }
}

impl Shape {
    pub(super) fn read(bits: &mut Bits<'_>, ruler: &'static Ruler) -> Option<Self> {
        bits.skip(1);
        let window = window(bits);
        let is_kaiser = bits.flag();
        let is_short = window == Window::Short;
        let bands = bits.take(if is_short { 4 } else { 6 }) as usize;
        let groups = match window {
            Window::Short => groups(bits),
            _ => once(0..1).collect(),
        };
        let shape = Self {
            window,
            is_kaiser,
            bands,
            groups,
            ruler,
        };
        let is_predicted = !is_short && bits.flag();
        (!is_predicted && bands < shape.edges().len()).then_some(shape)
    }

    pub(super) fn is_short(&self) -> bool {
        self.window == Window::Short
    }

    /// How many blocks it has, and how many lines there are in each.
    pub(super) fn blocks(&self) -> (usize, usize) {
        if self.is_short() {
            (BLOCKS, SHORT)
        } else {
            (1, LINES)
        }
    }

    /// Where the bands of a block begin, and where the last ends.
    pub(super) fn edges(&self) -> &'static [u16] {
        if self.is_short() {
            self.ruler.short
        } else {
            self.ruler.long
        }
    }

    /// The band from which on no noise is shaped.
    pub(super) fn highest(&self) -> usize {
        self.ruler.highest
    }

    pub(super) fn groups(&self) -> usize {
        self.groups.len()
    }

    pub(super) fn cells(&self) -> impl Iterator<Item = Cell> {
        let bands = self.edges()[..=self.bands].windows(2);
        self.groups.iter().flat_map(move |blocks| {
            bands.clone().map(|edges| Cell {
                blocks: blocks.clone(),
                lines: edges[0].into()..edges[1].into(),
            })
        })
    }
}

impl Cell {
    /// Where its lines are among those of the frame, a block at a time.
    pub(super) fn places(&self) -> impl Iterator<Item = Range<usize>> {
        let Self { blocks, lines } = self;
        blocks
            .clone()
            .map(|block| block * SHORT + lines.start..block * SHORT + lines.end)
    }
}

fn groups(bits: &mut Bits<'_>) -> Vec<Range<usize>> {
    let mut groups: Vec<Range<usize>> = Vec::new();
    for block in 0..BLOCKS {
        let goes_on = block > 0 && bits.flag();
        match groups.last_mut().filter(|_| goes_on) {
            Some(group) => group.end += 1,
            None => groups.push(block..block + 1),
        }
    }
    groups
}

#[cfg(test)]
mod tests;
