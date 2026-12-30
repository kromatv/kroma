//! Squares that are drawn from the samples round them as a whole.

use super::{ALONG, DOWN, Has, MEAN, MIDDLE, mean};

const SIDE: usize = 16;
type Line = [i16; SIDE];

/// How samples go on across a square and down it, 32 times as large.
struct Slope {
    first: i32,
    across: i32,
    down: i32,
}

/// Draws a square of sixteen in the way numbered `way`, which is not that of smaller ones.
pub(crate) fn draw_whole(way: u8, (plane, stride): (&mut [i16], usize), (at, has): (usize, Has)) {
    let above = line(has.above, |nth| plane[at - stride + nth]);
    let left = line(has.left, |nth| plane[at + nth * stride - 1]);
    let is_aslant = way > MEAN && has.corner;
    let slope = is_aslant.then(|| Slope::of(&above, &left, plane[at - stride - 1]));
    let mean = mean((SIDE, has), [&left, &above].map(|line| line.iter().sum()));
    let rows = plane[at..].chunks_mut(stride).take(SIDE);
    for (down, row) in rows.enumerate() {
        let row = &mut row[..SIDE];
        match (way, &slope) {
            (_, Some(slope)) => slope.draw(row, down as i32),
            (DOWN, _) => row.copy_from_slice(&above),
            (ALONG, _) => row.fill(left[down]),
            _ => row.fill(mean),
        }
    }
}

/// The samples beside a square, if they are there.
fn line(is_there: bool, sample: impl Fn(usize) -> i16) -> Line {
    if is_there {
        std::array::from_fn(sample)
    } else {
        [MIDDLE; SIDE]
    }
}

impl Slope {
    fn of(above: &Line, left: &Line, corner: i16) -> Self {
        let slope = |line: &Line| {
            let before = line[..SIDE / 2 - 1].iter().rev().chain([&corner]);
            let pairs = line[SIDE / 2..].iter().zip(before);
            let pairs = pairs.map(|(after, before)| i32::from(after - before));
            let sum: i32 = pairs.zip(1..).map(|(gap, far)| gap * far).sum();
            (5 * sum + 32) >> 6
        };
        let [across, down] = [above, left].map(slope);
        let last = i32::from(above[SIDE - 1]) + i32::from(left[SIDE - 1]);
        Self {
            first: 16 * last + 16 - 7 * (across + down),
            across,
            down,
        }
    }

    fn draw(&self, row: &mut [i16], down: i32) {
        let first = self.first + self.down * down;
        for (to, across) in row.iter_mut().zip(0..) {
            *to = ((first + self.across * across) >> 5).clamp(0, 255) as i16;
        }
    }
}
