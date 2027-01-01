use std::array::from_fn;

use super::steps::{COARSE, FINE, Steps, UNLIKE};
use super::turned::{Turn, Way, turn};
use crate::aac::highs::slot::SLOTS;
use crate::bits::Bits;

/// How many bands are told apart in what is heard.
pub(super) const WIDTHS: usize = 20;
/// How many can be told.
const MOST: usize = 34;

/// What one part of a frame comes to.
pub(in crate::aac::highs) struct Part {
    /// The slot it ends at.
    pub(super) until: usize,
    /// How each band is turned there.
    pub(super) turns: [Turn; WIDTHS],
}

/// What a track tells of two channels that it has as one, from frame to frame.
pub(in crate::aac::highs) struct Width {
    /// How many decibels louder the left is.
    louder: Scale,
    alike: Scale,
    has_more: bool,
}

/// One number of each band.
struct Scale {
    ways: [&'static Steps; 2],
    is_other: bool,
    /// How many bands are told, if any.
    count: usize,
    /// The steps told last. None before some are told by themselves.
    last: Vec<i32>,
}

impl Default for Width {
    fn default() -> Self {
        Self {
            louder: Scale::of([&COARSE, &FINE]),
            alike: Scale::of([&UNLIKE; 2]),
            has_more: false,
        }
    }
}

impl Width {
    /// The parts of a frame, one after another, or `None` where it is damaged.
    pub(in crate::aac::highs) fn read(&mut self, bits: &mut Bits<'_>) -> Option<Vec<Part>> {
        if bits.flag() {
            self.louder.change(bits)?;
            self.alike.change(bits)?;
            self.has_more = bits.flag();
        }
        let mut ends = ends(bits)?;
        let mut louder = self.louder.read(bits, ends.len())?;
        let mut alike = self.alike.read(bits, ends.len())?;
        if self.has_more {
            pass(bits);
        }
        if ends.last() != Some(&SLOTS) {
            ends.push(SLOTS);
            louder.push(self.louder.now());
            alike.push(self.alike.now());
        }
        let way = self.way();
        let each = ends.into_iter().zip(louder.iter().zip(&alike));
        let part = |(until, (louder, alike)): (_, (&[f32; WIDTHS], &[f32; WIDTHS]))| Part {
            until,
            turns: from_fn(|band| turn((louder[band], alike[band]), way)),
        };
        Some(each.map(part).collect())
    }

    fn way(&self) -> Way {
        if self.alike.is_other {
            Way::Mostly
        } else {
            Way::Even
        }
    }
}

// The slot that each part ends at. What comes after the last goes on as it was.
fn ends(bits: &mut Bits<'_>) -> Option<Vec<usize>> {
    const COUNTS: [usize; 4] = [0, 1, 2, 4];
    if !bits.flag() {
        let count = COUNTS[bits.take(2) as usize];
        return Some((1..=count).map(|nth| nth * SLOTS / count).collect());
    }
    let count = bits.take(2) + 1;
    let ends: Vec<_> = (0..count).map(|_| bits.take(5) as usize + 1).collect();
    ends.is_sorted().then_some(ends)
}

// Goes past the phases, which a decoder may leave out.
fn pass(bits: &mut Bits<'_>) {
    const MOST: u32 = 15;
    let bytes = match bits.take(4) {
        MOST => MOST + bits.take(8),
        bytes => bytes,
    };
    bits.skip(8 * bytes as usize);
}

impl Scale {
    fn of(ways: [&'static Steps; 2]) -> Self {
        Self {
            ways,
            is_other: false,
            count: 0,
            last: Vec::new(),
        }
    }

    fn change(&mut self, bits: &mut Bits<'_>) -> Option<()> {
        const COUNTS: [usize; 3] = [WIDTHS / 2, WIDTHS, MOST];
        if !bits.flag() {
            self.count = 0;
            self.last = vec![0];
            return Some(());
        }
        let way = bits.take(3) as usize;
        self.is_other = way >= COUNTS.len();
        self.count = *[COUNTS; 2].as_flattened().get(way)?;
        Some(())
    }

    // What each of so many parts tells of the bands.
    fn read(&mut self, bits: &mut Bits<'_>, parts: usize) -> Option<Vec<[f32; WIDTHS]>> {
        let steps = self.ways[usize::from(self.is_other)];
        let each = (0..parts).map(|_| {
            if self.count > 0 {
                let before = (0..self.count).map(|band| spread(&self.last, band, self.count));
                let before: Vec<_> = before.collect();
                let is_by_time = bits.flag();
                let told = steps.read(bits, is_by_time.then_some(&before), self.count);
                if !(is_by_time && self.last.is_empty()) {
                    self.last = steps.are_likely(&told).then_some(told)?;
                }
            }
            Some(self.now())
        });
        each.collect()
    }

    // What was told last of each band that is heard.
    fn now(&self) -> [f32; WIDTHS] {
        let steps = self.ways[usize::from(self.is_other)];
        let last = &self.last;
        if last.len() == MOST {
            return TOGETHER.map(|bands| {
                let sum: i32 = bands.iter().map(|band| last[*band]).sum();
                steps.worth(sum / bands.len() as i32)
            });
        }
        from_fn(|band| steps.worth(spread(last, band, WIDTHS)))
    }
}

// The step of one of `count` bands, by those of as many as were told.
fn spread(steps: &[i32], band: usize, count: usize) -> i32 {
    let at = band * steps.len() / count;
    steps.get(at).copied().unwrap_or(0)
}

/// Which of 34 bands make each of 20, as often as they count.
const TOGETHER: [&[usize]; WIDTHS] = [
    &[0, 0, 1],
    &[1, 2, 2],
    &[3, 3, 4],
    &[4, 5, 5],
    &[6, 7],
    &[8, 9],
    &[10],
    &[11],
    &[12, 13],
    &[14, 15],
    &[16],
    &[17],
    &[18],
    &[19],
    &[20, 21],
    &[22, 23],
    &[24, 25],
    &[26, 27],
    &[28, 29, 30, 31],
    &[32, 33],
];

#[cfg(test)]
mod tests;
