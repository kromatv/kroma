use super::border::{BORDER, CORNER};
use super::{angle, line};
use crate::lanes::Eight;

const WIDE: usize = 16;
const EVEN: u8 = 1;
const SMOOTH: u8 = 0;

/// Sixteen rows of what is drawn before it is put where it belongs.
type Drawn = [i16; WIDE * WIDE];

/// Draws a block of `side` numbers at `at` of a plane, `STEP` apart, from its `border`
/// in a mode of H.265.
#[inline(always)]
pub(crate) fn draw<const STEP: usize>(
    (border, mode): (&[i16; BORDER], u8),
    side: usize,
    (plane, stride, at): (&mut [i16], usize, usize),
) {
    let mut drawn = [0; WIDE * WIDE];
    match mode {
        SMOOTH => smooth(border, side, &mut drawn),
        EVEN => even(border, side, &mut drawn),
        _ => aslant((border, mode), side, &mut drawn),
    }
    let is_turned = matches!(mode, 2..=17);
    match side {
        2 => put_two::<STEP>(&drawn, is_turned, (plane, stride, at)),
        4 => put_four::<STEP>(&drawn, is_turned, (plane, stride, at)),
        _ => put_eights::<STEP>((&drawn, side), is_turned, (plane, stride, at)),
    }
}

fn smooth(border: &[i16; BORDER], side: usize, drawn: &mut Drawn) {
    let one = 32768 / side as i32;
    let share = |nth: usize| ((nth as i32 + 1) * one).min(32767) as i16;
    let along = [0, 8].map(|begins| Eight::of(&std::array::from_fn(|at| share(begins + at))));
    let (right, below) = (
        Eight::all(border[CORNER + 1 + side]),
        Eight::all(border[CORNER - 1 - side]),
    );
    for down in 0..side {
        let left = Eight::all(border[CORNER - 1 - down]);
        let share = Eight::all(share(down));
        for across in (0..side).step_by(8) {
            let above = Eight::at(border, CORNER + 1 + across);
            let between = left.plus(right.minus(left).part(along[across / 8]));
            let under = above.plus(below.minus(above).part(share));
            between
                .plus(under)
                .halved()
                .put(drawn, down * WIDE + across);
        }
    }
}

fn even(border: &[i16; BORDER], side: usize, drawn: &mut Drawn) {
    let round = border[CORNER - side..=CORNER + side].iter();
    let sum = round.map(|number| i32::from(*number)).sum::<i32>() - i32::from(border[CORNER]);
    let middle = (sum + side as i32) >> (side.ilog2() + 1);
    drawn[..side * WIDE].fill(middle as i16);
}

/// Follows an angle from one side of the border. The modes that follow it from the
/// left are drawn as if from above.
fn aslant((border, mode): (&[i16; BORDER], u8), side: usize, drawn: &mut Drawn) {
    let angle = angle(mode);
    let line = line::<{ WIDE + 40 }>((border, mode), side, WIDE);
    for down in 0..side {
        let at = (down as i32 + 1) * angle;
        let begins = (WIDE as i32 + 1 + (at >> 5)) as usize;
        let share = Eight::all(((at & 31) << 10) as i16);
        for across in (0..side).step_by(8) {
            let near = Eight::at(&line, begins + across);
            let next = Eight::at(&line, begins + across + 1);
            near.plus(next.minus(near).part(share))
                .put(drawn, down * WIDE + across);
        }
    }
}

fn put_two<const STEP: usize>(
    drawn: &Drawn,
    is_turned: bool,
    (plane, stride, at): (&mut [i16], usize, usize),
) {
    for down in 0..2 {
        for across in 0..2 {
            let from = if is_turned {
                across * WIDE + down
            } else {
                down * WIDE + across
            };
            plane[at + down * stride + across * STEP] = drawn[from];
        }
    }
}

fn put_four<const STEP: usize>(
    drawn: &Drawn,
    is_turned: bool,
    (plane, stride, at): (&mut [i16], usize, usize),
) {
    let rows = [0, 1, 2, 3].map(|down| Eight::at(drawn, down * WIDE));
    let rows = if is_turned {
        Eight::turned_four(rows)
    } else {
        rows
    };
    for (down, row) in rows.into_iter().enumerate() {
        super::plane::put_four::<STEP>(plane, at + down * stride, row);
    }
}

fn put_eights<const STEP: usize>(
    (drawn, side): (&Drawn, usize),
    is_turned: bool,
    (plane, stride, at): (&mut [i16], usize, usize),
) {
    for corner in 0..(side / 8) * (side / 8) {
        let (across, down) = (corner % (side / 8) * 8, corner / (side / 8) * 8);
        let begins = if is_turned {
            across * WIDE + down
        } else {
            down * WIDE + across
        };
        let rows = std::array::from_fn(|row| Eight::at(drawn, begins + row * WIDE));
        let rows = if is_turned { Eight::turned(rows) } else { rows };
        for (row, eight) in rows.into_iter().enumerate() {
            super::plane::put_eight::<STEP>(
                plane,
                at + (down + row) * stride + across * STEP,
                eight,
            );
        }
    }
}
