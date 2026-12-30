use super::Edges;
use crate::lanes::Eight;
use crate::plane::{Plane, eight_rows, eight_rows_mut};

/// From which difference on an edge is one of the picture, by how coarse its blocks are.
const LEAST: [u8; 52] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18,
    20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64,
];
/// How much a sample changes at most.
pub(super) const MOST: [u8; 54] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3,
    3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 24,
];
/// How strongly half of an edge may be smoothed: not at all, a little or strongly.
const WAYS: usize = 3;
/// How fine levels may be.
const FINEST: i32 = -24;
const COARSEST: i32 = 51;

/// How the edges of a picture are smoothed.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Smoother {
    pub(crate) depth: i32,
    /// How much sooner than usual an edge is smoothed, and how much more.
    pub(crate) more: [i32; 2],
}

/// Samples across eight lines: four before the edge and four after it.
type Lines = [Eight; 8];

impl Edges {
    /// Smooths `plane`, which is that of the picture number `nth` of both.
    pub(crate) fn smooth(&self, nth: usize, plane: &mut Plane, by: Smoother) {
        let forms = Forms::new(by);
        for row in 0..self.size[1] {
            self.row::<0>(nth, row, (plane, &forms));
            self.row::<1>(nth, row, (plane, &forms));
        }
    }

    /// Smooths the edges at the left of the squares of a row, or those above them.
    fn row<const SIDE: usize>(&self, nth: usize, row: usize, (plane, forms): (&mut Plane, &Forms)) {
        let across = self.size[0];
        // The first ones are at the end of the picture.
        let [first, before] = [[1, 1], [0, across]][SIDE];
        let begins = row * across + first;
        if begins < before {
            return;
        }
        let all = begins..(row + 1) * across;
        let coarseness = &self.coarseness[nth];
        let here = &coarseness[all.clone()];
        let before = &coarseness[begins - before..all.end - before];
        let strengths = &self.strengths[SIDE][all];
        let first = plane.at([8 * first, 8 * row]);
        let edges = strengths.iter().zip(here.iter().zip(before));
        for (column, (strengths, (here, before))) in edges.enumerate() {
            let strengths = strengths >> (2 * nth) & 0x33;
            if strengths == 0 {
                continue;
            }
            let coarseness = (i32::from(*here) + i32::from(*before) + 1) >> 1;
            let form = forms.of(coarseness, strengths);
            let place = (first + 8 * column, plane.stride);
            if SIDE == 0 {
                form.smooth_left(&mut plane.each, place);
            } else {
                form.smooth_above(&mut plane.each, place);
            }
        }
    }
}

/// What eight lines are smoothed by.
struct Form {
    least: Eight,
    most: Eight,
    highest: Eight,
}

/// Every form there is in a picture.
struct Forms {
    /// From which bend on each half of an edge is left as it is, and how much its samples
    /// change at most.
    each: Vec<[i16; 4]>,
    highest: Eight,
}

impl Forms {
    fn new(Smoother { depth, more }: Smoother) -> Self {
        let raised = |value: u8| i16::from(value) << (depth - 8);
        let of = |coarseness: i32, way: usize| {
            if way == 0 {
                return [0; 2];
            }
            let least = LEAST[(coarseness + more[0]).clamp(0, 51) as usize];
            let stronger = 2 * (way as i32 - 1);
            let most = MOST[(coarseness + stronger + more[1]).clamp(0, 53) as usize];
            [raised(least), raised(most)]
        };
        let ways = |coarseness: i32| {
            (0..WAYS * WAYS).map(move |both| {
                let [first, last] = [both % WAYS, both / WAYS].map(|way| of(coarseness, way));
                [first[0], last[0], first[1], last[1]]
            })
        };
        Self {
            each: (FINEST..=COARSEST).flat_map(ways).collect(),
            highest: Eight::all((1 << depth) - 1),
        }
    }

    /// That of an edge whose halves are as strong as `strengths` say in their lowest and
    /// highest four bits.
    #[inline(always)]
    fn of(&self, coarseness: i32, strengths: u8) -> Form {
        let [first, last] = [strengths & 3, strengths >> 4].map(|way| usize::from(way).min(2));
        let coarseness = (coarseness - FINEST) as usize;
        let form = self.each.get((coarseness * WAYS + last) * WAYS + first);
        let four = Eight::of_four(form.unwrap_or(&[0; 4]));
        let twice = four.woven(four)[0];
        let [least, most] = twice.woven_pairs(twice);
        Form {
            least,
            most,
            highest: self.highest,
        }
    }
}

impl Form {
    #[inline(never)]
    fn smooth_left(&self, plane: &mut [i16], (at, stride): (usize, usize)) {
        let place = (at - 4, stride);
        let Some(rows) = eight_rows::<8>(plane, place) else {
            return;
        };
        let lines = Eight::turned(rows.map(Eight::of));
        let Some(lines) = self.smoothed(&lines) else {
            return;
        };
        let rows = eight_rows_mut(plane, place).into_iter().flatten();
        for (row, line) in rows.zip(Eight::turned(lines)) {
            *row = line.each();
        }
    }

    #[inline(never)]
    fn smooth_above(&self, plane: &mut [i16], (at, stride): (usize, usize)) {
        let place = (at - 4 * stride, stride);
        let Some(rows) = eight_rows::<8>(plane, place) else {
            return;
        };
        let Some(lines) = self.smoothed(&rows.map(Eight::of)) else {
            return;
        };
        let rows = eight_rows_mut(plane, place).into_iter().flatten();
        for (row, line) in rows.zip(lines) {
            *row = line.each();
        }
    }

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
        let little = self.a_little(lines, further, is_smooth);
        if is_strong.is_nothing() {
            return Some(little);
        }
        let strong = self.strongly(lines);
        let [_, a, b, c, d, e, f, _] =
            std::array::from_fn(|nth| little[nth].replaced(strong[nth], is_strong));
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

    /// Changes only the lines that `are_smooth`. `further` says for each side whether its
    /// second sample changes too.
    #[inline(always)]
    fn a_little(&self, lines: &Lines, further: [Eight; 2], are_smooth: Eight) -> Lines {
        let [p3, p2, p1, p0, q0, q1, q2, q3] = *lines;
        let nothing = Eight::all(0);
        let more = across([p1, p0, q0, q1]);
        let least_of_picture = self.most.times(Eight::all(10));
        let is_edge = least_of_picture.over(more.size()).only(are_smooth);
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

/// How far the samples on both sides of an edge are from meeting.
#[inline(always)]
fn across([p1, p0, q0, q1]: [Eight; 4]) -> Eight {
    let (near, far) = (q0.minus(p0), q1.minus(p1));
    let nine = near.plus(near.times(Eight::all(8)));
    let three = far.plus(far).plus(far);
    nine.minus(three).plus(Eight::all(8)).lowered(4)
}
