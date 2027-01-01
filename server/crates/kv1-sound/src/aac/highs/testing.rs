//! High notes written field by field.

use crate::aac::testing::Fields;

/// The bands 13 to 26 in ten fine ones, five wide ones and one of noise.
pub(super) const HEAD: [(u32, u32); 10] = [
    (0, 1),
    (5, 4),
    (14, 4),
    (0, 3 + 2),
    (1, 1),
    (1, 1),
    (2, 2),
    (0, 1),
    (1, 2),
    (0b10_10_11, 6),
];

/// How the levels of a frame are told: by themselves, or by how they change.
pub(super) enum By {
    Band,
    Time,
}

/// A frame of one channel, in one part told in the wide bands.
pub(super) fn frame(by: &By) -> Fields {
    let flag = matches!(by, By::Time).into();
    let begins = [(0, 1), (0, 2), (0, 2), (0, 1), (flag, 1), (flag, 1), (0, 2)];
    let levels: &[(u32, u32)] = match by {
        By::Band => &[(30, 7), (0, 4 * 2), (10, 5)],
        By::Time => &[(0, 5 * 2), (0, 1)],
    };
    [&begins, levels, &NOTHING_MORE].concat()
}

// No tone, and nothing of another kind.
const NOTHING_MORE: [(u32, u32); 2] = [(0, 1), (0, 1)];
