use super::Edges;
use super::smoothed::MOST;
use crate::coarser::of_chroma;
use crate::lanes::Eight;
use crate::plane::{Plane, eight_rows, eight_rows_mut};

/// How fine and how coarse the levels of the luma may be.
const FINEST: i32 = -24;
const COARSEST: i32 = 51;
/// What stands for an edge with a block that is drawn from its own picture.
const IS_ALONE: u8 = 0b10;

/// How the edges of a plane of the chroma are smoothed.
#[derive(Clone, Copy, Debug)]
pub(crate) struct OfChroma {
    pub(crate) depth: i32,
    /// How much coarser its levels are than those of the luma, as is told for all the
    /// picture.
    pub(crate) shift: i32,
    /// How much more than usual an edge is smoothed.
    pub(crate) more: i32,
}

/// How much the samples beside an edge change at most.
struct Most {
    by_coarseness: Vec<i16>,
    highest: Eight,
}

impl Most {
    fn new(by: OfChroma) -> Self {
        let most = |coarseness: i32| {
            let coarseness = of_chroma(coarseness, by.shift, by.depth) + 2 + by.more;
            i16::from(MOST[coarseness.clamp(0, 53) as usize]) << (by.depth - 8)
        };
        Self {
            by_coarseness: (FINEST..=COARSEST).map(most).collect(),
            highest: Eight::all((1 << by.depth) - 1),
        }
    }

    fn of(&self, both: [i8; 2]) -> i16 {
        let [one, other] = both.map(i32::from);
        let at = ((one + other + 1) >> 1) - FINEST;
        self.by_coarseness
            .get(at as usize)
            .copied()
            .unwrap_or_default()
    }
}

impl Edges {
    /// Smooths a plane of the chroma, which is that of the picture number `nth` of both,
    /// where a block drawn from its own picture meets another.
    pub(crate) fn smooth_chroma(&self, nth: usize, plane: &mut Plane, by: OfChroma) {
        let most = Most::new(by);
        for row in (0..self.size[1]).step_by(2) {
            for column in (2..self.size[0]).step_by(2) {
                self.edge::<0>((nth, [column, row]), plane, &most);
            }
            if row == 0 {
                continue;
            }
            for column in (0..self.size[0]).step_by(2) {
                self.edge::<1>((nth, [column, row]), plane, &most);
            }
        }
    }

    /// Smooths eight samples of the edge at the left of a square of eight, or of the one
    /// above it, which lie along two squares of the luma.
    #[inline(always)]
    fn edge<const SIDE: usize>(
        &self,
        (nth, at): (usize, [usize; 2]),
        plane: &mut Plane,
        most: &Most,
    ) {
        let halves = [0, 1].map(|half| self.most_of::<SIDE>((nth, at, half), most));
        if halves == [0; 2] {
            return;
        }
        let four = Eight::of_four(&[halves[0], halves[1], 0, 0]);
        let four = four.woven(four)[0];
        let most_of_each = four.woven_pairs(four)[0];
        let begins = plane.at(at.map(|at| 4 * at));
        if SIDE == 0 {
            left((plane, begins), (most_of_each, most.highest));
        } else {
            above((plane, begins), (most_of_each, most.highest));
        }
    }

    /// How much half of an edge changes at most.
    #[inline(always)]
    fn most_of<const SIDE: usize>(
        &self,
        (nth, mut at, half): (usize, [usize; 2], usize),
        most: &Most,
    ) -> i16 {
        let across = self.size[0];
        at[1 - SIDE] += half;
        if at[1 - SIDE] >= self.size[1 - SIDE] {
            return 0;
        }
        let here = at[1] * across + at[0];
        if self.strengths[SIDE][here] >> (2 * nth) & IS_ALONE == 0 {
            return 0;
        }
        let before = here - [1, across][SIDE];
        let coarseness = &self.coarseness[nth];
        most.of([coarseness[here], coarseness[before]])
    }
}

/// The two samples beside an edge, of the two before it and the two after it.
#[inline(always)]
fn smoothed([p1, p0, q0, q1]: [Eight; 4], (most, highest): (Eight, Eight)) -> [Eight; 2] {
    let nothing = Eight::all(0);
    let apart = q0.minus(p0).raised(2).plus(p1.minus(q1));
    let more = apart.plus(Eight::all(4)).lowered(3);
    let more = more.least(most).most(nothing.minus(most));
    [p0.plus(more), q0.minus(more)].map(|sample| sample.least(highest).most(nothing))
}

fn left((plane, begins): (&mut Plane, usize), by: (Eight, Eight)) {
    let place = (begins - 4, plane.stride);
    let Some(rows) = eight_rows::<8>(&plane.each, place) else {
        return;
    };
    let mut lines = Eight::turned(rows.map(Eight::of));
    let [_, _, p1, p0, q0, q1, _, _] = lines;
    [lines[3], lines[4]] = smoothed([p1, p0, q0, q1], by);
    let rows = eight_rows_mut(&mut plane.each, place).into_iter().flatten();
    for (row, line) in rows.zip(Eight::turned(lines)) {
        *row = line.each();
    }
}

fn above((plane, begins): (&mut Plane, usize), by: (Eight, Eight)) {
    let line =
        |back: usize| Eight::at(&plane.each, begins + back * plane.stride - 2 * plane.stride);
    let [p0, q0] = smoothed([0, 1, 2, 3].map(line), by);
    p0.put(&mut plane.each, begins - plane.stride);
    q0.put(&mut plane.each, begins);
}
