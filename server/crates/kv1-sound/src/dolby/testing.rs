//! Headers of Dolby frames, a field at a time.

use crate::bits::testing::written;

/// `fields`, each a value and how many bits it takes, then zeros up to `size`
/// bytes.
pub(super) fn frame(fields: &[(u32, u32)], size: usize) -> Vec<u8> {
    let mut frame = written(fields);
    frame.resize(size, 0);
    frame
}

const SYNC: (u32, u32) = (0x0B77, 16);

/// Five channels and a bass at 448 kb/s, of 1792 bytes.
pub(super) fn plain() -> Vec<u8> {
    const LEVELS: (u32, u32) = (0, 4);
    frame(
        &[
            SYNC,
            (0, 16),
            (0, 2),
            (30, 6),
            (8, 5),
            (0, 3),
            (7, 3),
            LEVELS,
            (1, 1),
        ],
        1792,
    )
}

/// The same enhanced, of `size` bytes and six blocks, with what follows its
/// mixing and its services in `more`.
pub(super) fn enhanced(size: u32, more: &[(u32, u32)]) -> Vec<u8> {
    const NO_LEVELS: [(u32, u32); 2] = [(0, 5), (0, 1)];
    let words = (size / 2 - 1, 11);
    let head = [
        SYNC,
        (0, 2),
        (0, 3),
        words,
        (0, 2),
        (3, 2),
        (7, 3),
        (1, 1),
        (16, 5),
    ];
    frame(&[&head, &NO_LEVELS[..], more].concat(), size as usize)
}

/// A frame of `size` bytes whose channels, at `places`, go with the one before.
pub(super) fn dependent(size: u32, places: u32) -> Vec<u8> {
    let words = (size / 2 - 1, 11);
    let head = [
        SYNC,
        (1, 2),
        (0, 3),
        words,
        (0, 2),
        (3, 2),
        (2, 3),
        (0, 1),
        (16, 5),
    ];
    let more = [(0, 5), (0, 1), (1, 1), (places, 16), (0, 3)];
    frame(&[&head[..], &more[..]].concat(), size as usize)
}
