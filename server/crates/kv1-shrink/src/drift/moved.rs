use super::Plane;
use super::plane::ROOM;
use crate::lanes::Eight;

/// The filters of H.265 for each eighth of a sample, in sixty-fourths.
const EIGHTHS: [[i32; 4]; 9] = [
    [0, 64, 0, 0],
    [-2, 58, 10, -2],
    [-4, 54, 16, -2],
    [-6, 46, 28, -4],
    [-4, 36, 36, -4],
    [-4, 28, 46, -6],
    [-2, 16, 54, -4],
    [-2, 10, 58, -2],
    [0, 0, 64, 0],
];

/// The filters for each sixteenth of a sample up to half of one, in 65536ths. The
/// second is told by how far it is under one, and that for a half is of the sums of
/// two samples each.
static SIXTEENTHS: [[i16; 4]; 9] = {
    let mut all = [[0; 4]; 9];
    let mut at = 0;
    while at < 36 {
        let (nth, tap) = (at / 4, at % 4);
        let both = EIGHTHS[nth / 2][tap] + EIGHTHS[nth.div_ceil(2)][tap];
        let of_all = (if tap == 1 { both - 128 } else { both }) * 512;
        all[nth][tap] = if of_all > i16::MAX as i32 {
            i16::MAX
        } else {
            of_all as i16
        };
        at += 1;
    }
    all
};
const HALF: usize = 8;

/// Part of a plane.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Rect {
    pub(crate) at: [usize; 2],
    pub(crate) size: [usize; 2],
}

/// Where the samples of a part are taken from, in sixteenths, and whether they are the
/// second of two to be drawn from.
#[derive(Clone, Copy, Debug)]
pub(crate) struct From {
    pub(crate) vector: [i32; 2],
    pub(crate) is_second: bool,
}

/// Four numbers beside each other become the one between the middle two.
trait Filter: Copy {
    fn of(self, four: [Eight; 4]) -> Eight;
}

/// The second of the four as it is.
#[derive(Clone, Copy)]
struct Still;

/// Nearer to the second than to the third.
#[derive(Clone, Copy)]
struct Near([Eight; 4]);

/// Nearer to the third.
#[derive(Clone, Copy)]
struct Far(Near);

/// Halfway.
#[derive(Clone, Copy)]
struct Between([Eight; 2]);

impl Filter for Still {
    #[inline(always)]
    fn of(self, [_, here, _, _]: [Eight; 4]) -> Eight {
        here
    }
}

impl Filter for Near {
    #[inline(always)]
    fn of(self, [a, b, c, d]: [Eight; 4]) -> Eight {
        let Self([first, second, third, fourth]) = self;
        let outer = a.share(first).plus(d.share(fourth)).plus(Eight::all(2));
        b.plus(b.share(second)).plus(c.share(third).plus(outer))
    }
}

impl Filter for Far {
    #[inline(always)]
    fn of(self, [a, b, c, d]: [Eight; 4]) -> Eight {
        self.0.of([d, c, b, a])
    }
}

impl Filter for Between {
    #[inline(always)]
    fn of(self, [a, b, c, d]: [Eight; 4]) -> Eight {
        let Self([outer, inner]) = self;
        let both = b.plus(c);
        both.plus(both.share(inner))
            .plus(a.plus(d).share(outer).plus(Eight::all(1)))
    }
}

impl Near {
    fn new(sixteenth: usize) -> Self {
        Self(SIXTEENTHS[sixteenth].map(Eight::all))
    }
}

impl Between {
    fn new() -> Self {
        let [outer, inner, ..] = SIXTEENTHS[HALF].map(Eight::all);
        Self([outer, inner])
    }
}

/// Calls `$draw` with the filter for a sixteenth of a sample.
macro_rules! filtered {
    ($sixteenth:expr, |$filter:ident| $draw:expr) => {
        match $sixteenth {
            0 => {
                let $filter = Still;
                $draw
            }
            HALF => {
                let $filter = Between::new();
                $draw
            }
            near if near < HALF => {
                let $filter = Near::new(near);
                $draw
            }
            far => {
                let $filter = Far(Near::new(2 * HALF - far));
                $draw
            }
        }
    };
}

/// Where a part is drawn from, and where to.
struct Move<'a> {
    from: &'a [i16],
    to: &'a mut [i16],
    /// Where both begin.
    begins: [usize; 2],
    stride: usize,
    size: [usize; 2],
    is_second: bool,
}

impl Move<'_> {
    fn draw<const STEP: usize>(&mut self, [across, down]: [usize; 2]) {
        filtered!(across, |along| filtered!(down, |under| self
            .filtered::<STEP>(along, under)));
    }

    #[inline(never)]
    fn filtered<const STEP: usize>(&mut self, along: impl Filter, under: impl Filter) {
        for across in (0..self.size[0]).step_by(8) {
            self.column::<STEP>(across, along, under);
        }
    }

    /// Draws the eight columns from `across` on.
    #[inline(always)]
    fn column<const STEP: usize>(&mut self, across: usize, along: impl Filter, under: impl Filter) {
        let (stride, from) = (self.stride, self.from);
        let row = |at: usize| {
            let all = from.get(at - STEP..).and_then(<[i16]>::first_chunk::<14>);
            let all = all.unwrap_or(&[0; 14]);
            along.of([0, 1, 2, 3].map(|nth| Eight::at(all, nth * STEP)))
        };
        let [mut begins, mut to] = self.begins.map(|begins| begins + across);
        begins -= stride;
        let mut four = [
            row(begins),
            row(begins),
            row(begins + stride),
            row(begins + 2 * stride),
        ];
        begins += 3 * stride;
        for _ in 0..self.size[1] {
            four = [four[1], four[2], four[3], row(begins)];
            let drawn = under.of(four);
            let drawn = if self.is_second {
                Eight::at(self.to, to).middle(drawn)
            } else {
                drawn
            };
            drawn.put(self.to, to);
            begins += stride;
            to += stride;
        }
    }
}

impl Plane {
    /// Draws a part of `STEP` planes from those of another picture.
    #[inline(never)]
    pub(crate) fn bring<const STEP: usize>(&mut self, other: &Self, part: Rect, from: From) {
        const FARTHEST: i32 = ROOM as i32 - 12;
        let whole = |side: usize, step: usize| {
            let at = part.at[side] as i32 + (from.vector[side] >> 4) * step as i32;
            (at.clamp(-FARTHEST, other.size[side] as i32 + 4) + ROOM as i32) as usize
        };
        let begins = whole(1, 1) * other.stride + whole(0, STEP);
        let mut part = Move {
            from: &other.each,
            begins: [begins, self.at(part.at)],
            stride: self.stride,
            to: &mut self.each,
            size: part.size,
            is_second: from.is_second,
        };
        part.draw::<STEP>(from.vector.map(|side| (side & 15) as usize));
    }

    /// Makes the numbers of a part of each of two planes as large as `weights` say.
    pub(crate) fn weigh(&mut self, part: Rect, weights: [f32; 2]) {
        for down in 0..part.size[1] {
            let begins = self.at([part.at[0], part.at[1] + down]);
            let row = self.each[begins..begins + part.size[0]].iter_mut();
            for (number, weight) in row.zip(weights.into_iter().cycle()) {
                *number = (f32::from(*number) * weight) as i16;
            }
        }
    }
}
