use super::Spot;
use crate::coarser::Steps;
use crate::levels::{Levels, Shape, Which};
use crate::tree::{Block, Node};

const FARTHEST: i32 = 32000;

/// What the levels of a block of four samples a side are.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Manner {
    Cosines,
    Sines,
    /// The samples themselves.
    Plain,
}

type Turn = [[f32; 2]; 2];

impl Manner {
    pub(super) fn of(block: &Block, node: &Node, plane: usize) -> Self {
        match (node.is_plain[plane], block.is_alone && plane == 0) {
            (true, _) => Self::Plain,
            (false, true) => Self::Sines,
            (false, false) => Self::Cosines,
        }
    }

    /// The first two rows of the transform, over samples two by two.
    fn turn(self) -> Turn {
        const HALF: f32 = std::f32::consts::FRAC_1_SQRT_2;
        const LONG: f32 = 181.019_33;
        match self {
            Self::Sines => [[84.0 / LONG, 158.0 / LONG], [148.0 / LONG, -74.0 / LONG]],
            _ => [[HALF, HALF], [HALF, -HALF]],
        }
    }
}

// The nearest whole number, the even one of two as near.
#[inline(always)]
fn nearest(number: f32) -> i16 {
    const WHOLE: f32 = 12_582_912.0;
    ((number + WHOLE).to_bits() as i32 - WHOLE.to_bits() as i32) as i16
}

/// `[[a, b], [c, d]]` turned by `turn` along both sides.
#[inline(always)]
fn turned(turn: &Turn, numbers: [i16; 4]) -> [i16; 4] {
    let [a, b, c, d] = numbers.map(f32::from);
    let along = |row: [f32; 2], one: f32, other: f32| row[0] * one + row[1] * other;
    let [low, high] = turn.map(|row| [along(row, a, b), along(row, c, d)]);
    [
        along(turn[0], low[0], low[1]),
        along(turn[0], high[0], high[1]),
        along(turn[1], low[0], low[1]),
        along(turn[1], high[0], high[1]),
    ]
    .map(nearest)
}

fn flipped(turn: Turn) -> Turn {
    [[turn[0][0], turn[1][0]], [turn[0][1], turn[1][1]]]
}

impl Spot<'_> {
    fn places(&self, step: usize) -> [usize; 4] {
        [
            self.at,
            self.at + step,
            self.at + self.stride,
            self.at + self.stride + step,
        ]
    }

    /// Finds the coarser levels of a block of four samples a side, and what they
    /// change in how far it drifted.
    #[inline(never)]
    pub(super) fn smallest(
        &mut self,
        step: usize,
        (shape, steps, manner): (&Shape, &Steps, Manner),
        (levels, which): (&mut Levels, Which),
    ) {
        if which.is_none() {
            return;
        }
        let mut was = [0; 16];
        levels.spread((shape, levels.group(which, 0)), (&mut was, 4), |level| {
            level
        });
        let places = self.places(step);
        let block = if manner == Manner::Plain {
            self.plain(places, steps, &was)
        } else {
            self.in_twos(places, (steps, manner), &was)
        };
        levels.gather((shape, 0), &block, 4);
    }

    #[inline(always)]
    fn in_twos(
        &mut self,
        places: [usize; 4],
        (steps, manner): (&Steps, Manner),
        was: &[i16; 16],
    ) -> [i16; 16] {
        let turn = manner.turn();
        let drift = turned(&turn, places.map(|at| self.plane[at]));
        let mut levels = was.map(|level| if level == 0 { 0 } else { steps.alone.of(level) });
        let mut left = [0; 4];
        for (nth, place) in [0, 1, 4, 5].into_iter().enumerate() {
            let was = if was[place] == 0 {
                0
            } else {
                steps.coefficient(was[place])
            };
            let level = steps.level(was - i32::from(drift[nth]));
            levels[place] = level;
            left[nth] = (-was.clamp(-FARTHEST, FARTHEST) as i16)
                .saturating_add(level.wrapping_mul(steps.is));
        }
        if left != [0; 4] {
            let more = turned(&flipped(turn), left);
            for (place, more) in places.into_iter().zip(more) {
                self.plane[place] += more;
            }
        }
        levels
    }

    #[inline(always)]
    fn plain(&mut self, places: [usize; 4], steps: &Steps, was: &[i16; 16]) -> [i16; 16] {
        let mut levels = [0; 16];
        let mut left = [0; 4];
        for (place, level) in was.iter().enumerate().filter(|(_, level)| **level != 0) {
            let quarter = place / 8 * 2 + place % 4 / 2;
            let was = steps.coefficient(*level);
            let drift = i32::from(self.plane[places[quarter]]) / 2;
            levels[place] = steps.level(was - drift);
            left[quarter] += i32::from(levels[place]) * i32::from(steps.is) - was;
        }
        for (place, left) in places.into_iter().zip(left) {
            self.plane[place] += (left / 2) as i16;
        }
        levels
    }
}
