use super::Edges;
use crate::lanes::Eight;
use crate::plane::Plane;

/// From which difference on an edge is one of the picture, by how coarse its blocks are.
const LEAST: [u8; 52] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18,
    20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64,
];
/// How much a sample changes at most.
const MOST: [u8; 54] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3,
    3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 24,
];
const STRONG: u8 = 2;

/// How the edges of a picture are smoothed.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Smoother {
    pub(crate) depth: i32,
    /// How much sooner than usual an edge is smoothed, and how much more.
    pub(crate) more: [i32; 2],
}

/// An edge eight samples long: which side of its square it is at, the square, how
/// strongly each half of it is smoothed, and how coarse the levels beside it are.
#[derive(Clone, Copy)]
struct Edge {
    side: usize,
    square: [usize; 2],
    strengths: [u8; 2],
    coarseness: i32,
}

/// Samples across eight lines: four before the edge and four after it.
type Lines = [Eight; 8];

impl Edges {
    /// Smooths `plane`, which is that of the picture number `nth` of both.
    pub(crate) fn smooth(&self, nth: usize, plane: &mut Plane, by: Smoother) {
        for row in (0..self.size[1]).step_by(2) {
            self.row(nth, (0, row), (plane, by));
            self.row(nth, (1, row), (plane, by));
        }
    }

    /// Smooths the edges at the left of the blocks of a row, or those above them.
    fn row(&self, nth: usize, (side, row): (usize, usize), (plane, by): (&mut Plane, Smoother)) {
        let across = self.size[0];
        let begins = row * across;
        let further = if side == 0 { across } else { 1 };
        let all =
            &self.strengths[side][begins..(begins + 2 * across).min(self.strengths[side].len())];
        for column in (0..across).step_by(2) {
            let both = [all[column], all[column + further]].map(|both| both >> (2 * nth) & 3);
            if both == [0; 2] {
                continue;
            }
            let here = i32::from(self.coarseness[nth][row / 2 * (across / 2) + column / 2]);
            let edge = Edge {
                side,
                square: [column, row],
                strengths: both.map(|strength| strength.min(STRONG)),
                coarseness: (here + self.coarse_before(nth, side, [column, row]) + 1) >> 1,
            };
            by.smooth(plane, edge);
        }
    }

    /// How coarse the levels before the edge at a side of a square are.
    fn coarse_before(&self, nth: usize, side: usize, mut square: [usize; 2]) -> i32 {
        square[side] -= 1;
        let [column, row] = square;
        i32::from(self.coarseness[nth][row / 2 * (self.size[0] / 2) + column / 2])
    }
}

impl Smoother {
    fn most(&self, coarseness: i32) -> i16 {
        let most = MOST[(coarseness + self.more[1]).clamp(0, 53) as usize];
        i16::from(most) << (self.depth - 8)
    }

    fn smooth(&self, plane: &mut Plane, edge: Edge) {
        let form = self.form(edge);
        let at = plane.at(edge.square.map(|at| 4 * at));
        if edge.side == 0 {
            let rows: [usize; 8] = std::array::from_fn(|row| at + row * plane.stride - 4);
            let lines = Eight::turned(rows.map(|at| Eight::at(&plane.each, at)));
            if let Some(lines) = form.smoothed(&lines) {
                let lines = Eight::turned(lines);
                rows.into_iter()
                    .zip(lines)
                    .for_each(|(at, line)| line.put(&mut plane.each, at));
            }
            return;
        }
        let first = at - 4 * plane.stride;
        let rows: [usize; 8] = std::array::from_fn(|row| first + row * plane.stride);
        let lines = rows.map(|at| Eight::at(&plane.each, at));
        if let Some(lines) = form.smoothed(&lines) {
            for (at, line) in rows.into_iter().zip(lines).skip(1).take(6) {
                line.put(&mut plane.each, at);
            }
        }
    }

    #[inline(always)]
    fn form(&self, edge: Edge) -> Form {
        let least = LEAST[(edge.coarseness + self.more[0]).clamp(0, 51) as usize];
        let least = i16::from(least) << (self.depth - 8);
        let halves = edge.strengths.map(|strength| match strength {
            0 => [0; 2],
            _ => [
                least,
                self.most(edge.coarseness + 2 * (i32::from(strength) - 1)),
            ],
        });
        Form {
            least: halved(halves.map(|[least, _]| least)),
            most: halved(halves.map(|[_, most]| most)),
            highest: Eight::all((1 << self.depth) - 1),
        }
    }
}

/// The first of both in the first half, and the second in the other.
#[inline(always)]
fn halved(both: [i16; 2]) -> Eight {
    let [first, last] = both.map(Eight::all);
    first.woven_halves(last)[0]
}

/// What eight lines are smoothed by.
struct Form {
    least: Eight,
    most: Eight,
    highest: Eight,
}

impl Form {
    /// The lines, where any of them changes.
    #[inline(always)]
    fn smoothed(&self, lines: &Lines) -> Option<Lines> {
        let [p3, p2, p1, p0, q0, q1, q2, q3] = *lines;
        let before = p2.minus(p1).minus(p1.minus(p0)).size();
        let after = q2.minus(q1).minus(q1.minus(q0)).size();
        let sums = [before, after]
            .map(Eight::outer)
            .map(|[one, other]| one.plus(other));
        let bends = before.plus(after);
        let is_smooth = self.least.over(sums[0].plus(sums[1]));
        if is_smooth.is_nothing() {
            return None;
        }
        let is_strong = self.is_even(lines, bends).only(is_smooth);
        let further = self.least.plus(self.least.lowered(1)).lowered(3);
        let further = sums.map(|sum| further.over(sum));
        let little = self.a_little(lines, further);
        let strong = if is_strong.is_nothing() {
            little
        } else {
            self.strongly(lines)
        };
        let [_, a, b, c, d, e, f, _] = std::array::from_fn(|nth| {
            let smooth = little[nth].replaced(strong[nth], is_strong);
            lines[nth].replaced(smooth, is_smooth)
        });
        Some([p3, a, b, c, d, e, f, q3])
    }

    /// Whether the outer lines of each half hardly bend, nor differ from end to end.
    #[inline(always)]
    fn is_even(&self, lines: &Lines, bends: Eight) -> Eight {
        let [p3, _, _, p0, q0, _, _, q3] = *lines;
        let ends = p3.minus(p0).size().plus(q0.minus(q3).size());
        let farthest = self.most.times(Eight::all(5)).plus(Eight::all(1));
        let [first, last] = (self.least.lowered(2).over(bends.plus(bends)))
            .only(self.least.lowered(3).over(ends))
            .only(farthest.lowered(1).over(p0.minus(q0).size()))
            .outer();
        first.only(last)
    }

    #[inline(always)]
    fn strongly(&self, lines: &Lines) -> Lines {
        let [p3, p2, p1, p0, q0, q1, q2, q3] = *lines;
        let far = self.most.plus(self.most);
        let near = |sample: Eight, sum: Eight, bits: i32| {
            let wanted = sum.plus(Eight::all(1 << (bits - 1))).lowered(bits);
            wanted.most(sample.minus(far)).least(sample.plus(far))
        };
        let middle = p0.plus(q0);
        let (left, right) = (middle.plus(p1), middle.plus(q1));
        let twice = |one: Eight| one.plus(one);
        [
            p3,
            near(p2, twice(p3.plus(p2)).plus(p2).plus(left), 3),
            near(p1, left.plus(p2), 2),
            near(p0, twice(left).plus(p2).plus(q1), 3),
            near(q0, twice(right).plus(q2).plus(p1), 3),
            near(q1, right.plus(q2), 2),
            near(q2, twice(q3.plus(q2)).plus(q2).plus(right), 3),
            q3,
        ]
    }

    /// `further` says for each side whether its second sample changes too.
    #[inline(always)]
    fn a_little(&self, lines: &Lines, further: [Eight; 2]) -> Lines {
        let [p3, p2, p1, p0, q0, q1, q2, q3] = *lines;
        let nothing = Eight::all(0);
        let (near, far) = (q0.minus(p0), q1.minus(p1));
        let nine = near.plus(near.times(Eight::all(8)));
        let three = far.plus(far).plus(far);
        let more = nine.minus(three).plus(Eight::all(8)).lowered(4);
        let is_edge = self.most.times(Eight::all(10)).over(more.size());
        let held = |more: Eight, most: Eight| more.least(most).most(nothing.minus(most));
        let more = held(more, self.most).only(is_edge);
        let half = self.most.lowered(1);
        let within = |sample: Eight| sample.least(self.highest).most(nothing);
        let second = |[far, here, near]: [Eight; 3], more: Eight, is_there: Eight| {
            let middle = far.middle(near).minus(here).plus(more).lowered(1);
            within(here.plus(held(middle, half).only(is_there).only(is_edge)))
        };
        [
            p3,
            p2,
            second([p2, p1, p0], more, further[0]),
            within(p0.plus(more)),
            within(q0.minus(more)),
            second([q2, q1, q0], nothing.minus(more), further[1]),
            q2,
            q3,
        ]
    }
}
