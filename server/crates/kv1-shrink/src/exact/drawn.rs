use super::Samples;
use crate::drift::{BORDER, CORNER, angle, line};

const SMOOTH: u8 = 0;
const EVEN: u8 = 1;
const ACROSS: u8 = 10;
const DOWN: u8 = 26;
const WIDEST: usize = 32;

type Border = [i16; BORDER];

/// How a block is drawn from what is round it.
#[derive(Clone, Copy, Debug)]
pub(super) struct Edges {
    pub(super) mode: u8,
    /// Its size, as an exponent.
    pub(super) size: u32,
    pub(super) is_luma: bool,
    /// How many bits a sample has.
    pub(super) depth: i32,
    /// Whether an even border of a large block is taken for straight lines.
    pub(super) straightens: bool,
}

/// Draws a block from its `border`, to the last bit.
pub(super) fn draw(edges: &Edges, mut border: Border, drawn: &mut Samples) {
    let side = 1 << edges.size;
    let softens = edges.is_luma && side < WIDEST;
    if edges.is_soft() {
        soften(edges, side, &mut border);
    }
    match edges.mode {
        SMOOTH => smooth(&border, edges.size, drawn),
        EVEN => even(&border, (edges.size, softens), drawn),
        mode => {
            aslant((&border, mode), side, drawn);
            if softens && matches!(mode, ACROSS | DOWN) {
                bend((&border, mode), (side, (1 << edges.depth) - 1), drawn);
            }
        }
    }
}

impl Edges {
    /// Whether what is round the block is softened first.
    fn is_soft(&self) -> bool {
        const LEAST: [u8; 3] = [7, 1, 0];
        if !self.is_luma || self.mode == EVEN || self.size == 2 {
            return false;
        }
        let from_straight = self.mode.abs_diff(ACROSS).min(self.mode.abs_diff(DOWN));
        from_straight > LEAST[self.size as usize - 3]
    }
}

fn soften(edges: &Edges, side: usize, border: &mut Border) {
    let ends = [CORNER - 2 * side, CORNER, CORNER + 2 * side];
    let [first, corner, last] = ends.map(|at| i32::from(border[at]));
    let is_straight = |end: i32, middle: usize| {
        (corner + end - 2 * i32::from(border[middle])).abs() < 1 << (edges.depth - 5)
    };
    let may_be_straight = edges.straightens && side == WIDEST;
    if may_be_straight && is_straight(first, CORNER - side) && is_straight(last, CORNER + side) {
        for far in 1..2 * WIDEST as i32 {
            let between = |end: i32| (((64 - far) * corner + far * end + 32) >> 6) as i16;
            border[CORNER - far as usize] = between(first);
            border[CORNER + far as usize] = between(last);
        }
        return;
    }
    let mut before = border[ends[0]];
    for at in ends[0] + 1..ends[2] {
        let here = border[at];
        border[at] = (before + 2 * here + border[at + 1] + 2) >> 2;
        before = here;
    }
}

fn smooth(border: &Border, size: u32, drawn: &mut Samples) {
    let side = 1 << size;
    let above = &border[CORNER + 1..=CORNER + side];
    let at = |at: usize| i32::from(border[at]);
    let (right, below) = (at(CORNER + 1 + side), at(CORNER - 1 - side));
    for (down, row) in drawn[..side * side].chunks_exact_mut(side).enumerate() {
        let left = at(CORNER - 1 - down);
        let under = (down as i32 + 1) * below + side as i32;
        let share = (side - 1 - down) as i32;
        for ((place, above), across) in row.iter_mut().zip(above).zip(1..) {
            let between = (side as i32 - across) * left + across * right;
            *place = ((between + share * i32::from(*above) + under) >> (size + 1)) as i16;
        }
    }
}

fn even(border: &Border, (size, softens): (u32, bool), drawn: &mut Samples) {
    let side = 1 << size;
    let corner = i32::from(border[CORNER]);
    let round = border[CORNER - side..=CORNER + side].iter();
    let sum = round.map(|sample| i32::from(*sample)).sum::<i32>() - corner;
    let middle = ((sum + side as i32) >> (size + 1)) as i16;
    drawn[..side * side].fill(middle);
    if !softens {
        return;
    }
    for nth in 1..side {
        drawn[nth] = (border[CORNER + 1 + nth] + 3 * middle + 2) >> 2;
        drawn[nth * side] = (border[CORNER - 1 - nth] + 3 * middle + 2) >> 2;
    }
    drawn[0] = (border[CORNER - 1] + 2 * middle + border[CORNER + 1] + 2) >> 2;
}

/// Follows an angle from one side of the border.
fn aslant((border, mode): (&Border, u8), side: usize, drawn: &mut Samples) {
    let angle = angle(mode);
    let line = line::<{ 3 * WIDEST + 2 }>((border, mode), side, WIDEST);
    let is_from_above = mode >= 18;
    for down in 0..side {
        let at = (down as i32 + 1) * angle;
        let share = (at & 31) as i16;
        let two = &line[(WIDEST as i32 + 1 + (at >> 5)) as usize..][..side + 1];
        let mut row = [0; WIDEST];
        for ((place, near), next) in row.iter_mut().zip(two).zip(&two[1..]) {
            *place = ((32 - share) * near + share * next + 16) >> 5;
        }
        if is_from_above {
            drawn[down * side..][..side].copy_from_slice(&row[..side]);
        } else {
            let places = drawn[down..side * side].iter_mut().step_by(side);
            places.zip(row).for_each(|(place, sample)| *place = sample);
        }
    }
}

/// Bends the first samples of a block drawn straight across or down towards the side
/// they lie along.
fn bend((border, mode): (&Border, u8), (side, most): (usize, i16), drawn: &mut Samples) {
    let is_from_above = mode == DOWN;
    let first = drawn[0];
    for nth in 0..side {
        let along = border[if is_from_above {
            CORNER - 1 - nth
        } else {
            CORNER + 1 + nth
        }];
        let at = if is_from_above { nth * side } else { nth };
        drawn[at] = (first + ((along - border[CORNER]) >> 1)).clamp(0, most);
    }
}
