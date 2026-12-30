//! Which samples round a block each of its own is drawn from, in the ways that go aslant.

/// How many samples a line round a block has at most: those at its left, the corner, twice
/// as many above it, and one more at each end.
pub(super) const LINE: usize = 3 * 8 + 3;
/// Where the means of three begin, after those of two.
pub(super) const THREE: usize = 32;

/// The first way that goes aslant, and how many there are.
const FIRST: u8 = 3;
const COUNT: usize = 6;

/// For each sample of a block, from the first row on, the number of a mean.
type Map = [u8; 64];

static MAPS: [[Map; COUNT]; 2] = [maps(4), maps(8)];

/// Those of the block of `side` a side that is drawn in the way numbered `way`.
#[inline(always)]
pub(super) fn map(side: usize, way: u8) -> &'static Map {
    let way = usize::from(way.clamp(FIRST, FIRST + COUNT as u8 - 1) - FIRST);
    &MAPS[usize::from(side == 8)][way]
}

const fn maps(side: i32) -> [Map; COUNT] {
    let mut maps = [[0; 64]; COUNT];
    let mut way = 0;
    while way < COUNT {
        let mut at = 0;
        while at < side * side {
            let (is_three, from) = mean(way, side, [at % side, at / side]);
            let from = (side + 1 + from) as usize;
            let from = if is_three { THREE + from } else { from };
            maps[way][at as usize] = from as u8;
            at += 1;
        }
        way += 1;
    }
    maps
}

/// Whether a sample is the mean of three, and how far from the corner the middle one of
/// them is, or the first of two.
const fn mean(way: usize, side: i32, [across, down]: [i32; 2]) -> (bool, i32) {
    match way {
        0 => (true, across + down + 2),
        1 => (true, across - down),
        2 => steep(across, down),
        3 => flat(across, down),
        4 => (down % 2 == 1, 1 + across + down / 2 + down % 2),
        _ => up(side, across, down),
    }
}

const fn steep(across: i32, down: i32) -> (bool, i32) {
    let far = 2 * across - down;
    match far {
        0.. if down % 2 == 0 => (false, across - down / 2),
        -1.. => (true, across - down / 2),
        _ => (true, far + 1),
    }
}

const fn flat(across: i32, down: i32) -> (bool, i32) {
    let far = 2 * down - across;
    match far {
        0.. if across % 2 == 0 => (false, across / 2 - down - 1),
        -1.. => (true, across / 2 - down),
        _ => (true, -far - 1),
    }
}

const fn up(side: i32, across: i32, down: i32) -> (bool, i32) {
    let at = down + across / 2;
    match across + 2 * down - (2 * side - 3) {
        0 => (true, -side),
        1.. => (false, -side - 1),
        _ if across % 2 == 0 => (false, -at - 2),
        _ => (true, -at - 2),
    }
}

#[cfg(test)]
mod tests;
