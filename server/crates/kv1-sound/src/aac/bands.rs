use std::ops::Range;

use super::tables::{LONG_BANDS, SHORT_BANDS};
use super::{LINES, SHORT};

/// The most bands a frame has: those of eight groups of short blocks.
pub(super) const MOST: usize = 120;
/// One number for each band of each group.
pub(super) type PerBand = [f32; MOST];

const HIGHEST: f32 = 20_000.0;
// How far under the threshold of hearing nothing is worth coding, in decibels.
const UNDER_HEARING: f32 = -40.0;
// How much of a sound hides others, a bark above it and a bark under it.
const HIDES_ABOVE: f32 = -1.5;
const HIDES_BELOW: f32 = -3.0;

/// The bands the lines of one block are coded in.
pub(super) struct Bands {
    pub(super) spans: Vec<Range<usize>>,
    /// The energy under which a band is not heard at all.
    pub(super) silence: Vec<f32>,
    /// How much of a band hides the one above it, and the one under it.
    pub(super) above: Vec<f32>,
    pub(super) below: Vec<f32>,
    /// How many lines a block has.
    pub(super) block: usize,
}

impl Bands {
    pub(super) fn long(rate: f32) -> Self {
        Self::of(&LONG_BANDS, LINES, rate)
    }

    /// Those of a channel for the bass alone, which has no line above the twelfth.
    pub(super) fn bass(rate: f32) -> Self {
        const LAST: usize = 3;
        Self::of(&LONG_BANDS[..=LAST], LINES, rate)
    }

    pub(super) fn short(rate: f32) -> Self {
        Self::of(&SHORT_BANDS, SHORT, rate)
    }

    fn of(edges: &[u16], block: usize, rate: f32) -> Self {
        let hertz = |line: f32| line * rate / 2.0 / block as f32;
        let top = HIGHEST.min(rate / 2.0) + rate / 2.0 / 60.0;
        let edges = edges
            .iter()
            .take_while(|edge| hertz(f32::from(**edge)) <= top);
        let edges: Vec<usize> = edges.map(|edge| usize::from(*edge)).collect();
        let spans: Vec<Range<usize>> = edges.windows(2).map(|two| two[0]..two[1]).collect();
        let middle = |span: &Range<usize>| bark(hertz((span.start + span.end) as f32 / 2.0));
        let middles: Vec<f32> = spans.iter().map(middle).collect();
        let hides = |slope: f32| {
            let next = middles.windows(2).map(|two| two[1] - two[0]);
            next.map(|barks| 10f32.powf(slope * barks)).collect()
        };
        Self {
            silence: spans
                .iter()
                .map(|span| silence(span, block, hertz))
                .collect(),
            above: hides(HIDES_ABOVE),
            below: hides(HIDES_BELOW),
            spans,
            block,
        }
    }
}

fn bark(hertz: f32) -> f32 {
    13.3 * (0.00076 * hertz).atan() + 3.5 * ((hertz / 7500.0).powi(2)).atan()
}

fn silence(span: &Range<usize>, block: usize, hertz: impl Fn(f32) -> f32) -> f32 {
    const BLOCKS: f32 = 8.0;
    let heard = span
        .clone()
        .map(|line| least_heard(hertz(line as f32 + 0.5)));
    let decibels = heard.fold(0.0, f32::min) + UNDER_HEARING;
    let loudest = 2.0 * (block as f32).powi(2) / 2.0;
    10f32.powf(decibels / 10.0) * loudest * span.len() as f32 / block as f32 * BLOCKS
}

// The level a tone of `hertz` is first heard at, in decibels (Terhardt).
fn least_heard(hertz: f32) -> f32 {
    let khz = (hertz / 1000.0).max(0.05);
    3.64 * khz.powf(-0.8) - 6.5 * (-0.6 * (khz - 3.3).powi(2)).exp() + 1e-3 * khz.powi(4)
}

/// How the lines of a frame are shared out: its blocks into groups, and each
/// group into bands.
#[derive(Clone, Copy)]
pub(super) struct Layout<'a> {
    pub(super) bands: &'a Bands,
    /// How many blocks each group has.
    pub(super) groups: &'a [usize],
}

/// One band of one group.
#[derive(Clone)]
pub(super) struct Cell {
    /// Its place among all of them.
    pub(super) index: usize,
    pub(super) band: usize,
    pub(super) blocks: usize,
    pub(super) width: usize,
    from: usize,
    block: usize,
}

impl Layout<'_> {
    /// How many cells a frame has.
    pub(super) fn count(&self) -> usize {
        self.groups.len() * self.bands.spans.len()
    }

    #[inline(always)]
    pub(super) fn cells(&self) -> impl Iterator<Item = Cell> {
        let mut first = 0;
        let groups = self.groups.iter().map(move |blocks| {
            first += blocks;
            (first - blocks, *blocks)
        });
        let block = self.bands.block;
        let cells = groups.flat_map(move |(first, blocks)| {
            let spans = self.bands.spans.iter().enumerate();
            spans.map(move |(band, span)| (first * block + span.start, span.len(), band, blocks))
        });
        cells
            .enumerate()
            .map(move |(index, (from, width, band, blocks))| Cell {
                index,
                band,
                blocks,
                width,
                from,
                block,
            })
    }
}

impl Cell {
    /// How many lines it has.
    pub(super) fn lines(&self) -> usize {
        self.width * self.blocks
    }

    /// Its lines among those of the frame, a block at a time.
    #[inline(always)]
    pub(super) fn of<'l>(&self, lines: &'l [f32]) -> impl Iterator<Item = &'l [f32]> + use<'l> {
        let Self {
            from,
            block,
            width,
            blocks,
            ..
        } = *self;
        (0..blocks).map(move |at| &lines[from + at * block..][..width])
    }
}
