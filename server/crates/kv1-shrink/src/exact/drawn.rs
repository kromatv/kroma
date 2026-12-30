use super::Samples;
use super::angles::{angle, line};
use super::border::{BORDER, CORNER};
use crate::lanes::Eight;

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
    /// How many bits a sample has.
    pub(super) depth: i32,
    /// Whether what it is drawn from is softened, as is that of the luma.
    pub(super) softens: bool,
    /// Whether an even border of a large block is taken for straight lines.
    pub(super) straightens: bool,
}

/// Draws a block from its `border`, to the last bit.
pub(super) fn draw(edges: &Edges, border: &mut Border, drawn: &mut Samples) {
    let side = 1 << edges.size;
    let softens = edges.softens && side < WIDEST;
    soften(edges, border);
    match edges.mode {
        SMOOTH => smooth(border, edges.size, drawn),
        EVEN => even(border, (edges.size, softens), drawn),
        mode => {
            aslant((border, mode), side, drawn);
            if softens && matches!(mode, ACROSS | DOWN) {
                bend((border, mode), (side, (1 << edges.depth) - 1), drawn);
            }
        }
    }
}

impl Edges {
    /// Whether what is round the block is softened first.
    fn is_soft(&self) -> bool {
        const LEAST: [u8; 3] = [7, 1, 0];
        if !self.softens || self.mode == EVEN || self.size == 2 {
            return false;
        }
        let from_straight = self.mode.abs_diff(ACROSS).min(self.mode.abs_diff(DOWN));
        from_straight > LEAST[self.size as usize - 3]
    }
}

/// Softens the `border` of a block where what is drawn from it is to be softer.
fn soften(edges: &Edges, border: &mut Border) {
    if !edges.is_soft() {
        return;
    }
    let side = 1 << edges.size;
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
    let was = *border;
    let two = Eight::all(2);
    for at in (ends[0] + 1..ends[2]).step_by(8) {
        let [before, here, after] = [at - 1, at, at + 1].map(|at| Eight::at(&was, at));
        let sum = before.plus(here).plus(here).plus(after);
        sum.plus(two).halved().halved().put(border, at);
    }
    border[ends[2]] = was[ends[2]];
}

/// From 1 on, along the widest block there is.
const ALONG: [i16; WIDEST] = {
    let mut along = [0; WIDEST];
    let mut at = 0;
    while at < WIDEST {
        along[at] = at as i16 + 1;
        at += 1;
    }
    along
};

fn smooth(border: &Border, size: u32, drawn: &mut Samples) {
    let side = 1 << size;
    let [whole, right] = [side as i16, border[CORNER + 1 + side]].map(Eight::all);
    let below = border[CORNER - 1 - side];
    for down in 0..side {
        let left = Eight::all(border[CORNER - 1 - down]);
        let share = Eight::all((side - 1 - down) as i16);
        let under = Eight::all(ALONG[down].wrapping_mul(below).wrapping_add(side as i16));
        for at in (0..side).step_by(8) {
            let (along, above) = (Eight::at(&ALONG, at), Eight::at(border, CORNER + 1 + at));
            let across = whole.minus(along).times(left).plus(along.times(right));
            let sum = across.plus(share.times(above)).plus(under);
            sum.without(size as i32 + 1).put(drawn, down * side + at);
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
    const ROOM: usize = 3 * WIDEST + 10;
    let angle = angle(mode);
    let line = line::<ROOM>((border, mode), side, WIDEST);
    let half = Eight::all(16);
    for down in 0..side {
        let far = (down as i32 + 1) * angle;
        let share = far as i16 & 31;
        let shares = [32 - share, share].map(Eight::all);
        let begins = (WIDEST as i32 + 1 + (far >> 5)) as usize;
        for at in (0..side).step_by(8) {
            let [near, next] =
                [0, 1].map(|nth| Eight::at(&line, begins + at + nth).times(shares[nth]));
            near.plus(next)
                .plus(half)
                .without(5)
                .put(drawn, down * side + at);
        }
    }
    if mode < 18 {
        turn_over(drawn, side);
    }
}

/// Makes the rows of a block its columns.
fn turn_over(drawn: &mut Samples, side: usize) {
    if side == 4 {
        let rows = [0, 4, 8, 12].map(|at| Eight::four_at(drawn, at));
        for (row, four) in Eight::turned_four(rows).into_iter().enumerate() {
            four.put(drawn, 4 * row);
        }
        return;
    }
    for nth in 0..(side / 8) * (side / 8) {
        let (across, down) = (nth % (side / 8) * 8, nth / (side / 8) * 8);
        if across < down {
            continue;
        }
        let both = [down * side + across, across * side + down];
        let turned = both.map(|begins| {
            let rows = std::array::from_fn(|row| Eight::at(drawn, begins + row * side));
            Eight::turned(rows)
        });
        for (rows, begins) in turned.into_iter().zip([both[1], both[0]]) {
            for (row, eight) in rows.into_iter().enumerate() {
                eight.put(drawn, begins + row * side);
            }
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
