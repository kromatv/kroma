use crate::sets::OfFilm;
use crate::tree::Around;

/// The most samples a block has on a side.
const WIDEST: usize = 32;
/// Where the corner is in a border: the samples at the left lie before it, the lowest
/// first, and those above after it.
pub(crate) const CORNER: usize = 2 * WIDEST;
/// How many samples a border has, and room to read eight from any of them.
pub(crate) const BORDER: usize = 2 * CORNER + 8;

/// Which samples round a square of the luma were drawn before it, and how many of
/// them at the right of those above it and below those at its left.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Near {
    pub(crate) left: bool,
    pub(crate) above: bool,
    pub(crate) corner: bool,
    pub(crate) right: usize,
    pub(crate) below: usize,
}

/// When each square of four samples a side of a tree is drawn.
static TURNS: [[u8; 16]; 16] = {
    let mut turns = [[0; 16]; 16];
    let mut at = 0;
    while at < 16 * 16 * 4 {
        let (across, down, bit) = (at / 4 % 16, at / 64, at % 4);
        turns[down][across] |=
            ((across >> bit & 1) << (2 * bit) | (down >> bit & 1) << (2 * bit + 1)) as u8;
        at += 1;
    }
    turns
};

/// What is round the square of `side` samples that begins at `at`.
pub(crate) fn near(film: &OfFilm, around: Around, (at, side): ([i32; 2], i32)) -> Near {
    let whole = 1 << film.blocks[1];
    let within = at.map(|at| at & (whole - 1));
    let left = within[0] > 0 || around.left;
    let above = within[1] > 0 || around.above;
    let [has_right, has_below] = are_before(whole, around, (within, side));
    let more = |has: bool, side_of: usize| {
        let left = film.size[side_of] - at[side_of] - side;
        if has { left.clamp(0, side) as usize } else { 0 }
    };
    Near {
        left,
        above,
        corner: if within == [0; 2] {
            around.above_left
        } else {
            left && above
        },
        right: more(has_right, 0),
        below: more(left && has_below, 1),
    }
}

/// Whether what lies at the right above a square `within` its tree, and what lies at
/// the left below it, come before it.
fn are_before(whole: i32, around: Around, ([across, down], side): ([i32; 2], i32)) -> [bool; 2] {
    let turn =
        |across: i32, down: i32| TURNS[(down >> 2) as usize & 15][(across >> 2) as usize & 15];
    let here = turn(across, down);
    let right = match (across + side == whole, down == 0) {
        (true, true) => around.above_right,
        (true, false) => false,
        (false, true) => around.above,
        (false, false) => turn(across + side, down - 1) < here,
    };
    let is_in_tree = down + side < whole;
    let below = is_in_tree && (across == 0 || turn(across - 1, down + side) < here);
    [right, below]
}

/// The numbers round a block of `side` numbers at `at` of a plane, `STEP` apart, those
/// that are missing taken from beside them, or `nothing` where all are. `near` tells
/// of a square `shrunk` times halved.
#[inline(always)]
pub(crate) fn border<const STEP: usize>(
    near: Near,
    (plane, stride, at): (&[i16], usize, usize),
    (side, shrunk, nothing): (usize, u32, i16),
) -> [i16; BORDER] {
    let mut border = [nothing; BORDER];
    let (below, right) = (near.below >> shrunk, near.right >> shrunk);
    if near.left {
        for down in 0..side + below {
            border[CORNER - 1 - down] = plane[at + down * stride - STEP];
        }
    }
    if near.corner {
        border[CORNER] = plane[at - stride - STEP];
    }
    if near.above {
        let above = plane[at - stride..].iter().step_by(STEP);
        let places = &mut border[CORNER + 1..CORNER + 1 + side + right];
        places
            .iter_mut()
            .zip(above)
            .for_each(|(place, above)| *place = *above);
    }
    fill(&mut border, near, (side, below, right));
    border
}

#[inline(always)]
fn fill(border: &mut [i16; BORDER], near: Near, (side, below, right): (usize, usize, usize)) {
    if !(near.left || near.above || near.corner) {
        return;
    }
    if !near.corner {
        border[CORNER] = border[if near.left { CORNER - 1 } else { CORNER + 1 }];
    }
    let lowest = if near.left {
        CORNER - side - below
    } else {
        CORNER
    };
    let value = border[lowest];
    border[CORNER - 2 * side..lowest].fill(value);
    let last = if near.above {
        CORNER + side + right
    } else {
        CORNER
    };
    let value = border[last];
    border[last + 1..CORNER + 1 + 2 * side].fill(value);
}
