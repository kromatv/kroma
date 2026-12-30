//! What is added to the samples of a picture once its edges are smooth, tree by tree,
//! to the last bit.

mod told;

pub(crate) use told::Told;

use crate::lanes::Eight;
use crate::plane::Plane;
use std::ops::Range;

/// The widest tree there is, and a sample round it.
const WIDEST: usize = 64 + 2;

/// What is added to a plane of a tree.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum Offsets {
    #[default]
    None,
    /// To the samples of each of four bands, from the one of this number on.
    Bands(u8, [i16; 4]),
    /// To those that lie lower than what is beside them in this direction, lower than
    /// one of both, higher, and higher than both.
    Edges(u8, [i16; 4]),
}

/// Adds to a picture what is told of each of its trees.
pub(crate) struct Adder {
    /// A tree as it was, and what is round it.
    was: Box<[i16; WIDEST * (WIDEST + 8)]>,
    /// The last row of the trees above, before anything was added to it.
    above: Vec<i16>,
    below: Vec<i16>,
}

/// How far apart two rows are in the copy of a tree.
const STRIDE: usize = WIDEST + 8;

impl Default for Adder {
    fn default() -> Self {
        Self {
            was: Box::new([0; WIDEST * STRIDE]),
            above: Vec::new(),
            below: Vec::new(),
        }
    }
}

/// A tree: where it begins, and how large it is.
#[derive(Clone, Copy)]
struct Place {
    at: [usize; 2],
    size: [usize; 2],
    /// Whether nothing goes with what lies above it, and with what lies under it.
    is_cut: [bool; 2],
}

impl Place {
    /// Its columns and rows that have one beside them on both sides, those of a plane
    /// `wide` samples wide where the samples compared lie in the direction `way`.
    fn inner(self, wide: usize, way: u8) -> [Range<usize>; 2] {
        let is_outermost = [self.at[0] == 0, self.at[0] + self.size[0] == wide];
        let inner = |side: usize, is_kept: [bool; 2]| {
            let [first, last] =
                is_kept.map(|is_kept| usize::from(is_kept && way != 1 - side as u8));
            first..self.size[side] - last
        };
        [inner(0, is_outermost), inner(1, self.is_cut)]
    }
}

impl Adder {
    /// Adds what is `told` to the plane number `nth`, whose trees have `1 << size` samples
    /// a side, of `depth` bits each.
    pub(crate) fn add(
        &mut self,
        (nth, plane): (usize, &mut Plane),
        told: &Told,
        (size, depth): (u32, i32),
    ) {
        if told.is_none(nth) {
            return;
        }
        let side = 1 << size;
        for row in [&mut self.above, &mut self.below] {
            row.resize(plane.size[0] + 2 + 8, 0);
        }
        for down in (0..plane.size[1]).step_by(side) {
            let last = (down + side).min(plane.size[1]) - 1;
            keep(plane, last, &mut self.below);
            self.row((nth, plane), (down, side), (told, depth));
            std::mem::swap(&mut self.above, &mut self.below);
        }
    }

    fn row(
        &mut self,
        (nth, plane): (usize, &mut Plane),
        (down, side): (usize, usize),
        (told, depth): (&Told, i32),
    ) {
        let ([wide, high], row) = (plane.size, down / side);
        let mut before = [0; WIDEST];
        let is_cut = [
            down == 0 || told.is_cut(row),
            down + side >= high || told.is_cut(row + 1),
        ];
        for across in (0..wide).step_by(side) {
            let place = Place {
                at: [across, down],
                size: [side.min(wide - across), side.min(high - down)],
                is_cut,
            };
            let after = last_column(plane, place);
            match told.of(nth, [across / side, row]) {
                Offsets::None => {}
                Offsets::Bands(from, by) => bands((plane, depth), place, (from, by)),
                Offsets::Edges(way, by) => {
                    self.copy(plane, place, &before);
                    self.edges((plane, depth), place, (way, by));
                }
            }
            before = after;
        }
    }

    /// Copies a tree and what is round it, as they were before anything was added: the
    /// column `before` it and the row `above` it were changed since.
    fn copy(&mut self, plane: &Plane, place: Place, before: &[i16; WIDEST]) {
        let [wide, high] = place.size;
        let begins = plane.at(place.at) - 1;
        for row in 0..=high {
            let from = &plane.each[begins + row * plane.stride..][..wide + 2];
            self.was[(row + 1) * STRIDE..][..wide + 2].copy_from_slice(from);
        }
        self.was[..wide + 2].copy_from_slice(&self.above[place.at[0]..][..wide + 2]);
        if place.at[0] > 0 {
            for (row, sample) in before[..high].iter().enumerate() {
                self.was[(row + 1) * STRIDE] = *sample;
            }
        }
    }

    fn edges(&self, (plane, depth): (&mut Plane, i32), place: Place, (way, by): (u8, [i16; 4])) {
        let [columns, rows] = place.inner(plane.size[0], way);
        let beside = match way {
            0 => 1,
            1 => STRIDE,
            2 => STRIDE + 1,
            _ => STRIDE - 1,
        };
        let lines = Lines {
            by: by.map(Eight::all),
            most: Eight::all((1 << depth) - 1),
        };
        let last = place.size[0] - 1;
        let wide = place.size[0].next_multiple_of(8);
        for row in rows {
            let here = (row + 1) * STRIDE + 1;
            let three = [here, here - beside, here + beside];
            let three = three.map(|at| &self.was[at..at + wide]);
            let to = plane.at(place.at) + row * plane.stride;
            let line = &mut plane.each[to..to + wide];
            let ends = [line[0], line[last]];
            lines.edges(three, line);
            if columns.start > 0 {
                line[0] = ends[0];
            }
            if columns.end <= last {
                line[last] = ends[1];
            }
        }
    }
}

/// What is added to the samples of a line.
struct Lines {
    by: [Eight; 4],
    most: Eight,
}

impl Lines {
    /// Puts into `to` the samples of a line and what is added to them, by how they lie to
    /// those of two others.
    #[inline(always)]
    fn edges(&self, [here, one, other]: [&[i16]; 3], to: &mut [i16]) {
        let [here, one, other] = [here, one, other].map(|line| line.as_chunks::<8>().0);
        let all = here.iter().zip(one.iter().zip(other));
        for (to, (here, (one, other))) in to.as_chunks_mut().0.iter_mut().zip(all) {
            let [here, one, other] = [here, one, other].map(Eight::of);
            let under = one.over(here).plus(other.over(here));
            let over = here.over(one).plus(here.over(other));
            *to = self.add(here, under.minus(over)).each();
        }
    }

    /// Adds what goes with each of four `kinds`, from -2 to 2 without nothing.
    #[inline(always)]
    fn add(&self, here: Eight, kinds: Eight) -> Eight {
        let wanted = [-2, -1, 1, 2].map(Eight::all);
        let [a, b, c, d] = [0, 1, 2, 3].map(|nth| kinds.where_is(wanted[nth], self.by[nth]));
        let added = here.plus(a.or(b).or(c.or(d)));
        added.least(self.most).most(Eight::all(0))
    }
}

/// Keeps the row `down` of a plane, and one sample at each of its ends.
fn keep(plane: &Plane, down: usize, row: &mut [i16]) {
    let begins = plane.at([0, down]) - 1;
    let len = plane.size[0] + 2;
    row[..len].copy_from_slice(&plane.each[begins..begins + len]);
}

fn last_column(plane: &Plane, Place { at, size, .. }: Place) -> [i16; WIDEST] {
    let begins = plane.at([at[0] + size[0] - 1, at[1]]);
    let mut column = [0; WIDEST];
    for (row, sample) in column[..size[1]].iter_mut().enumerate() {
        *sample = plane.each[begins + row * plane.stride];
    }
    column
}

/// Adds `by` to the samples of four bands of a tree, from the band `from` on.
fn bands((plane, depth): (&mut Plane, i32), place: Place, (from, by): (u8, [i16; 4])) {
    let [wide, high] = place.size;
    let begins = plane.at(place.at);
    let bands = [0, 1, 2, 3].map(|nth| Eight::all(i16::from((from + nth) % 32)));
    let by = by.map(Eight::all);
    let most = Eight::all((1 << depth) - 1);
    for row in 0..high {
        let at = begins + row * plane.stride;
        for eight in plane.each[at..at + wide.next_multiple_of(8)]
            .as_chunks_mut::<8>()
            .0
        {
            let here = Eight::at(eight, 0);
            let band = here.without(depth - 5);
            let [a, b, c, d] = [0, 1, 2, 3].map(|nth| band.where_is(bands[nth], by[nth]));
            let added = here.plus(a.or(b).or(c.or(d)));
            added.least(most).most(Eight::all(0)).put(eight, 0);
        }
    }
}

#[cfg(test)]
mod tests;
