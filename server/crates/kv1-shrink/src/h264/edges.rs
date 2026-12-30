//! The edges between the blocks of a picture, smoothed as the film says.

mod smoothed;

use super::sets::Smoothing;
use super::vectors::{Motion, Motions};
use crate::lanes::Eight;
use crate::plane::Plane;
use smoothed::Limits;

/// What the edges of a square are smoothed by, in both pictures.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Mark {
    pub(crate) coarseness: [u8; 2],
    /// Which of its squares of four hold levels of the luma, a bit for each.
    pub(crate) has: [u16; 2],
    pub(crate) is_alone: bool,
    pub(crate) is_in_eights: bool,
    /// Whether all of it moves alike.
    pub(crate) is_whole: bool,
}

/// The two ways edges go.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Way {
    /// Between what lies side by side.
    Beside,
    Below,
}

/// How strongly the edge between two squares is smoothed one of which is drawn from its
/// own picture, and that inside of it.
const FIRMLY: u8 = 4;
const STRONGLY: u8 = 3;

/// How strongly the edges of a square that go one way are smoothed: a bit for each of its
/// squares of four that hold levels or lie beside one that does, in both pictures, and for
/// each that moves apart from the one before it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
struct Edges {
    has: [u16; 2],
    are_apart: u16,
    /// Whether one of the squares at an edge is drawn from its own picture.
    are_firm: bool,
}

/// The samples of a square that lie along one edge, in both pictures.
struct Edge<'a> {
    way: Way,
    /// Where they begin in a plane.
    at: [usize; 2],
    /// What is said of the squares at both sides.
    marks: [&'a Mark; 2],
    /// How strongly they are smoothed, four at a time.
    strengths: [[u8; 4]; 2],
}

/// A square and the one before it.
struct Square<'a> {
    address: usize,
    way: Way,
    mark: &'a Mark,
    before: Option<&'a Mark>,
}

impl Way {
    /// How much further on the next square of four across the edges is among the sixteen
    /// of a square.
    fn step(self) -> usize {
        [1, 4][usize::from(self == Self::Below)]
    }

    /// The squares of four at the first of the edges, a bit for each.
    fn first(self) -> u16 {
        [0x1111, 0x000F][usize::from(self == Self::Below)]
    }

    /// The four bits of the edge number `edge`.
    fn four(self, bits: u16, edge: usize) -> [bool; 4] {
        let along = 5 - self.step();
        let bits = bits >> (edge * self.step());
        std::array::from_fn(|nth| bits >> (nth * along) & 1 == 1)
    }
}

/// Whether two parts do not come from the same places, a sample or more apart.
fn are_apart(one: &Motion, other: &Motion) -> bool {
    const SAMPLE: u16 = 4;
    if one == other {
        return false;
    }
    let are_far = |list: usize, of: usize| {
        let (one, other) = (one.vectors[list], other.vectors[of]);
        let far = |side: usize| one[side].abs_diff(other[side]) >= SAMPLE;
        far(0) || far(1)
    };
    let far = |list: usize, of: usize| one.from[list] != other.from[of] || are_far(list, of);
    (far(0, 0) || far(1, 1)) && (far(0, 1) || far(1, 0))
}

/// Smooths both pictures, whose squares left `marks`.
pub(crate) fn smooth(
    both: &mut [Plane; 2],
    (marks, motions): (&[Mark], &Motions),
    smoothing: Smoothing,
) {
    let across = motions.stride() / 4;
    for (address, mark) in marks.iter().enumerate() {
        let (column, row) = (address % across, address / across);
        let back = [(column > 0).then_some(1), (row > 0).then_some(across)];
        for (way, back) in [Way::Beside, Way::Below].into_iter().zip(back) {
            let square = Square {
                address,
                way,
                mark,
                before: back.map(|back| &marks[address - back]),
            };
            let edges = square.edges(motions);
            if edges != Edges::default() {
                let at = [16 * column, 16 * row];
                square.smooth(both, (at, &edges), smoothing);
            }
        }
    }
}

impl<'a> Square<'a> {
    /// Whether it or the one before it is drawn from its own picture.
    fn is_firm(&self) -> bool {
        self.mark.is_alone || self.before.is_some_and(|before| before.is_alone)
    }

    /// Which of its squares of four are at an edge smoothed by what they hold and how they
    /// move.
    fn are_there(&self) -> u16 {
        let first = self.way.first();
        let mut are_there = u16::MAX;
        if self.mark.is_in_eights {
            are_there = first | first << (2 * self.way.step());
        }
        if self.before.is_none() || self.is_firm() {
            are_there &= !first;
        }
        are_there
    }

    fn edges(&self, motions: &Motions) -> Edges {
        let (first, step) = (self.way.first(), self.way.step());
        let are_there = match self.mark.is_alone {
            true => 0,
            false => self.are_there(),
        };
        let has = [0, 1].map(|nth| {
            let before = self.before.map_or(0, |before| before.has[nth]);
            let has = self.mark.has[nth];
            (has | has << step & !first | before >> (3 * step) & first) & are_there
        });
        let looked_at = if self.mark.is_whole { first } else { u16::MAX };
        let looked_at = looked_at & are_there & !(has[0] & has[1]);
        Edges {
            has,
            are_apart: self.are_apart(motions, looked_at),
            are_firm: self.is_firm(),
        }
    }

    /// Which of the squares of four in `looked_at` move apart from those before them.
    fn are_apart(&self, motions: &Motions, looked_at: u16) -> u16 {
        let stride = motions.stride();
        let begins = motions.begins(self.address);
        let back = [1, stride][usize::from(self.way == Way::Below)];
        let mut left = looked_at;
        let mut apart = 0;
        while left != 0 {
            let nth = left.trailing_zeros() as usize;
            left &= left - 1;
            let at = begins + nth / 4 * stride + nth % 4;
            let is_apart = are_apart(motions.at(at), motions.at(at - back));
            apart |= u16::from(is_apart) << nth;
        }
        apart
    }

    fn smooth(
        &self,
        both: &mut [Plane; 2],
        (at, edges): ([usize; 2], &Edges),
        smoothing: Smoothing,
    ) {
        let step = if self.mark.is_in_eights { 2 } else { 1 };
        for edge in (0..4).step_by(step) {
            let Some(before) = (if edge == 0 {
                self.before
            } else {
                Some(self.mark)
            }) else {
                continue;
            };
            let mut at = at;
            at[usize::from(self.way == Way::Below)] += 4 * edge;
            let marks = [self.mark, before];
            let edge = Edge {
                way: self.way,
                at,
                marks,
                strengths: [0, 1].map(|nth| self.strengths(marks, edges, (nth, edge))),
            };
            edge.smooth(both, smoothing);
        }
    }

    /// How strongly the edge number `edge` is smoothed in the picture number `nth` of both.
    fn strengths(&self, marks: [&Mark; 2], edges: &Edges, (nth, edge): (usize, usize)) -> [u8; 4] {
        if marks.iter().any(|mark| mark.is_alone) {
            return [if edge == 0 { FIRMLY } else { STRONGLY }; 4];
        }
        let has = self.way.four(edges.has[nth], edge);
        let apart = self.way.four(edges.are_apart, edge);
        std::array::from_fn(|nth| u8::from(apart[nth]).max(2 * u8::from(has[nth])))
    }
}

impl Edge<'_> {
    fn smooth(&self, both: &mut [Plane; 2], smoothing: Smoothing) {
        for (nth, plane) in both.iter_mut().enumerate() {
            let strengths = self.strengths[nth];
            if strengths == [0; 4] {
                continue;
            }
            let sum = self.marks.map(|mark| i32::from(mark.coarseness[nth]));
            let mean = (sum[0] + sum[1] + 1) >> 1;
            if let Some(limits) = Limits::of(mean, smoothing.more) {
                let at = plane.at(self.at);
                edge_of(plane, (at, self.way), (&limits, strengths));
            }
        }
    }
}

/// Smooths sixteen samples along an edge, four by each of `strengths`.
fn edge_of(plane: &mut Plane, (at, way): (usize, Way), (limits, strengths): (&Limits, [u8; 4])) {
    let stride = plane.stride;
    let turned = |rows: [Eight; 8]| match way {
        Way::Below => rows,
        Way::Beside => Eight::turned(rows),
    };
    let halves = strengths.as_chunks().0.iter().enumerate();
    for (half, two) in halves.filter(|(_, two)| **two != [0; 2]) {
        let begins = match way {
            Way::Below => at + 8 * half - 4 * stride,
            Way::Beside => at + 8 * half * stride - 4,
        };
        let row = |nth: usize| begins + nth * stride;
        let rows = std::array::from_fn(|nth| Eight::at(&plane.each, row(nth)));
        let Some(rows) = limits.smoothed(turned(rows), *two) else {
            continue;
        };
        for (nth, eight) in turned(rows).into_iter().enumerate() {
            eight.put(&mut plane.each, row(nth));
        }
    }
}
