use super::border::{BORDER, CORNER};
use crate::lanes::Eight;

/// The step from one angle to the next in thirty-seconds of a sample, for the modes
/// from 2 on.
const ANGLES: [i32; 33] = [
    32, 26, 21, 17, 13, 9, 5, 2, 0, -2, -5, -9, -13, -17, -21, -26, -32, -26, -21, -17, -13, -9,
    -5, -2, 0, 2, 5, 9, 13, 17, 21, 26, 32,
];

/// How far along the other side the samples before the border lie, for the modes from
/// 11 on.
const BACK: [i32; 15] = [
    -4096, -1638, -910, -630, -482, -390, -315, -256, -315, -390, -482, -630, -910, -1638, -4096,
];

/// How far `mode` goes along a side of the border from one row to the next, in
/// thirty-seconds of a sample.
#[inline(always)]
pub(crate) fn angle(mode: u8) -> i32 {
    ANGLES[usize::from(mode) - 2]
}

/// The side of the border of a block of `side` samples an angle begins at, whose corner
/// comes to lie at `corner`, and before it what of the other side the angle reaches.
#[inline(always)]
pub(crate) fn line<const LEN: usize>(
    (border, mode): (&[i16; BORDER], u8),
    side: usize,
    corner: usize,
) -> [i16; LEN] {
    let mut line = [0; LEN];
    let is_from_left = mode < 18;
    let on = |far: usize, is_left: bool| border[if is_left { CORNER - far } else { CORNER + far }];
    line[corner] = border[CORNER];
    for far in (1..=2 * side).step_by(8) {
        let eight = if is_from_left {
            Eight::at(border, CORNER - far - 7).turned_round()
        } else {
            Eight::at(border, CORNER + far)
        };
        eight.put(&mut line, corner + far);
    }
    let last = (side as i32 * angle(mode)) >> 5;
    if last < -1 {
        let back = BACK[usize::from(mode) - 11];
        for before in last..0 {
            let far = (before * back + 128) >> 8;
            line[(corner as i32 + before) as usize] = on(far as usize, !is_from_left);
        }
    }
    line
}
