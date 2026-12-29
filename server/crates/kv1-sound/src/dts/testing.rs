//! Headers of DTS frames, a field at a time.

use super::frame::Frame;
use crate::bits::testing::written;

/// How long the frames made here say they are.
pub(super) const SIZE: usize = 400;

/// The fields of a frame of 512 samples at 48 kHz, five channels and a bass.
pub(super) fn fields() -> Vec<(u32, u32)> {
    vec![
        (0x7FFE_8001, 32),
        (1, 1),
        (31, 5),
        (0, 1),
        (15, 7),
        (SIZE as u32 - 1, 14),
        (9, 6),
        (13, 4),
        (15, 5),
        (0, 1),
        (0, 1),
        (0, 3),
        (0, 4),
        (0, 1),
        (2, 2),
        (1, 1),
        (0, 1),
        (7, 4),
        (0, 2),
        (6, 3),
        (0, 2),
        (0, 4),
    ]
}

/// The same with its field number `at` changed to `value`.
pub(crate) fn with(at: usize, value: u32) -> Vec<u8> {
    let mut fields = fields();
    fields[at].0 = value;
    written(&fields)
}

pub(super) fn frame() -> Frame {
    Frame::read(&written(&fields())).expect("a frame")
}
