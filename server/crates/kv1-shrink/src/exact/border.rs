use crate::lanes::Eight;
use crate::sets::OfFilm;
use crate::tree::Around;

/// The most samples a block has on a side.
const WIDEST: usize = 32;
/// Where the corner is in a border: the samples at the left lie before it, the lowest
/// first, and those above after it.
pub(super) const CORNER: usize = 2 * WIDEST;
/// How many samples a border has, and room to read eight from any of them.
pub(super) const BORDER: usize = 2 * CORNER + 8;

/// Which samples round a square of the luma were drawn before it, and how many of
/// them at the right of those above it and below those at its left.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Near {
    pub(super) left: bool,
    pub(super) above: bool,
    pub(super) corner: bool,
    pub(super) right: usize,
    pub(super) below: usize,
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
pub(super) fn near(film: &OfFilm, around: Around, (at, side): ([i32; 2], i32)) -> Near {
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

/// The samples round a block of `side` at `at` of a plane, those that are missing taken
/// from beside them, or `middle` where all are.
#[inline(always)]
pub(super) fn border(
    near: Near,
    (plane, stride, at): (&[i16], usize, usize),
    (side, middle): (usize, i16),
) -> [i16; BORDER] {
    let mut border = [middle; BORDER];
    if near.left {
        for down in 0..side + near.below {
            border[CORNER - 1 - down] = plane[at + down * stride - 1];
        }
    }
    if near.corner {
        border[CORNER] = plane[at - stride - 1];
    }
    let first = if near.above { 0 } else { side };
    for across in (first..side + near.right).step_by(8) {
        let above = Eight::at(plane, at - stride + across);
        above.put(&mut border, CORNER + 1 + across);
    }
    fill(&mut border, near, side);
    border
}

#[inline(always)]
fn fill(border: &mut [i16; BORDER], near: Near, side: usize) {
    // A slice may begin with the tree at the right above this one.
    let first = if near.above { 1 } else { 1 + side };
    if !(near.left || near.corner) {
        if first > side && near.right == 0 {
            return;
        }
        border[CORNER] = border[CORNER + first];
    } else if !near.corner {
        border[CORNER] = border[CORNER - 1];
    }
    let value = border[CORNER];
    border[CORNER + 1..CORNER + first].fill(value);
    let lowest = if near.left {
        CORNER - side - near.below
    } else {
        CORNER
    };
    let value = border[lowest];
    border[CORNER - 2 * side..lowest].fill(value);
    let last = CORNER + side + near.right;
    let value = border[last];
    border[last + 1..CORNER + 1 + 2 * side].fill(value);
}

#[cfg(test)]
mod tests {
    use super::*;

    const STRIDE: usize = 200;
    const AT: usize = 80 * STRIDE + 80;
    const NOTHING: i16 = 512;

    /// The samples round a block from the lowest at its left to the last above it, each
    /// that is missing taken from the one before it as the standard says.
    fn wanted(near: Near, plane: &[i16], side: usize) -> Vec<i16> {
        let left = (0..2 * side).rev().map(|down| {
            let is_there = near.left && down < side + near.below;
            is_there.then(|| plane[AT + down * STRIDE - 1])
        });
        let above = (0..2 * side).map(|across| {
            let is_there = if across < side {
                near.above
            } else {
                across < side + near.right
            };
            is_there.then(|| plane[AT - STRIDE + across])
        });
        let corner = near.corner.then(|| plane[AT - STRIDE - 1]);
        let all: Vec<Option<i16>> = left.chain([corner]).chain(above).collect();
        let first = all.iter().flatten().next().copied();
        let mut last = first.unwrap_or(NOTHING);
        let each = all.into_iter().map(|sample| {
            last = sample.unwrap_or(last);
            last
        });
        each.collect()
    }

    #[test]
    fn what_is_missing_round_a_block_is_taken_from_beside_it() {
        let plane: Vec<i16> = (0..STRIDE * STRIDE)
            .map(|at| (at * 7919 % 1021) as i16)
            .collect();
        for case in 0..128 {
            let is = |bit: usize| case >> bit & 1 == 1;
            let side = [4, 8, 16, 32][case >> 5];
            let near = Near {
                left: is(0),
                above: is(1),
                corner: is(0) && is(2),
                right: if is(3) { side } else { 0 },
                below: if is(0) && is(4) { side } else { 0 },
            };

            let border = border(near, (&plane, STRIDE, AT), (side, NOTHING));

            let round = &border[CORNER - 2 * side..=CORNER + 2 * side];
            assert_eq!(round, wanted(near, &plane, side), "{near:?} of {side}");
        }
    }
}
