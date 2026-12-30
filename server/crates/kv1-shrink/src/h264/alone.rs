//! What is drawn from the samples round it.

mod ways;
mod whole;

use ways::{LINE, THREE, map};
pub(crate) use whole::draw_whole;

/// The ways all samples of a row, or of a column, are alike, and that of the mean.
const DOWN: u8 = 0;
const ALONG: u8 = 1;
pub(crate) const MEAN: u8 = 2;

/// The samples round a block of `side` a side, from the lowest at its left up to the
/// corner and on to the farthest above it. The first and the last are there twice.
pub(crate) struct Border {
    side: usize,
    line: [i16; LINE],
    has: Has,
}

/// Which samples round a block are there: at its left, above it, at the corner and further
/// along above it.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Has {
    pub(crate) left: bool,
    pub(crate) above: bool,
    pub(crate) corner: bool,
    pub(crate) further: bool,
}

/// What stands for samples where there are none.
const MIDDLE: i16 = 128;

/// Three samples, the middle one twice.
#[inline(always)]
fn three([one, middle, other]: [i16; 3]) -> i16 {
    (one + 2 * middle + other + 2) >> 2
}

impl Border {
    /// The line round the block whose first sample is at `at`.
    pub(crate) fn new(
        side: usize,
        (plane, stride): (&[i16], usize),
        (at, has): (usize, Has),
    ) -> Self {
        let mut line = [MIDDLE; LINE];
        let corner = side + 1;
        if has.left {
            for (nth, to) in line[1..corner].iter_mut().rev().enumerate() {
                *to = plane[at + nth * stride - 1];
            }
        }
        if has.corner {
            line[corner] = plane[at - stride - 1];
        }
        if has.above {
            let count = if has.further { 2 * side } else { side };
            let above = &plane[at - stride..][..count];
            line[corner + 1..=corner + count].copy_from_slice(above);
            let last = above[count - 1];
            line[corner + count + 1..=corner + 2 * side].fill(last);
        }
        Self { side, line, has }.ended()
    }

    fn ended(mut self) -> Self {
        let last = 3 * self.side + 1;
        self.line[0] = self.line[1];
        self.line[last + 1] = self.line[last];
        self
    }

    /// The same with each sample smoothed by those beside it, as squares of eight have it.
    pub(crate) fn smoothed(self) -> Self {
        let Self { side, line, has } = self;
        let corner = side + 1;
        let last = corner + 2 * side;
        let mut smooth = line;
        let mut smooth_run = |first: usize, last: usize| {
            for (at, to) in smooth.iter_mut().enumerate().take(last + 1).skip(first) {
                let beside = [at.max(first + 1) - 1, at, (at + 1).min(last)];
                *to = three(beside.map(|at| line[at]));
            }
        };
        if has.corner {
            let first = if has.left { 1 } else { corner };
            smooth_run(first, if has.above { last } else { corner });
        } else {
            if has.left {
                smooth_run(1, side);
            }
            if has.above {
                smooth_run(corner + 1, last);
            }
        }
        Self {
            line: smooth,
            ..self
        }
        .ended()
    }

    fn mean(&self) -> i16 {
        let Self { side, line, has } = self;
        let sum = |line: &[i16]| line.iter().sum::<i16>();
        mean(
            (*side, *has),
            [sum(&line[1..=*side]), sum(&line[side + 2..=2 * side + 1])],
        )
    }

    /// Draws the block in the way numbered `way`.
    pub(crate) fn draw(&self, way: u8, (plane, stride): (&mut [i16], usize), at: usize) {
        let side = self.side;
        let rows = plane[at..].chunks_mut(stride).take(side);
        let corner = side + 1;
        match way {
            DOWN => rows.for_each(|row| {
                row[..side].copy_from_slice(&self.line[corner + 1..=corner + side]);
            }),
            ALONG => {
                let left = self.line[1..corner].iter().rev();
                rows.zip(left)
                    .for_each(|(row, left)| row[..side].fill(*left));
            }
            MEAN => {
                let mean = self.mean();
                rows.for_each(|row| row[..side].fill(mean));
            }
            _ => {
                let mixed = self.mixed();
                let map = map(side, way).chunks_exact(side);
                for (row, map) in rows.zip(map) {
                    let each = row.iter_mut().zip(map);
                    each.for_each(|(to, from)| *to = mixed[usize::from(from & 63)]);
                }
            }
        }
    }

    /// The mean of each sample of the line and the next, and those of three round each.
    fn mixed(&self) -> [i16; 2 * THREE] {
        let mut mixed = [0; 2 * THREE];
        let [twos, threes] = [0, THREE].map(|from| from..from + LINE - 1);
        let line = &self.line;
        for (to, two) in mixed[twos].iter_mut().zip(line.windows(2)) {
            *to = (two[0] + two[1] + 1) >> 1;
        }
        for (to, beside) in mixed[threes][1..].iter_mut().zip(line.array_windows()) {
            *to = three(*beside);
        }
        mixed
    }
}

/// The mean of samples whose sums are those at the left of a block of `side` a side and
/// those above it.
fn mean((side, has): (usize, Has), [left, above]: [i16; 2]) -> i16 {
    let side = side as i16;
    match (has.left, has.above) {
        (true, true) => (left + above + side) / (2 * side),
        (true, false) => (left + side / 2) / side,
        (false, true) => (above + side / 2) / side,
        _ => MIDDLE,
    }
}
