use crate::bits::Bits;

/// How many steps a frame is told in, each of two slots.
pub(super) const STEPS: usize = 16;
const MOST_PARTS: usize = 5;

/// When in a frame the high notes change.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Grid {
    /// The step each part begins at, and the one the last ends at, which may be in the
    /// next frame.
    pub(super) edges: Vec<usize>,
    /// Whether each part is told in the fine bands.
    pub(super) is_fine: Vec<bool>,
    /// The same as `edges` for the noise.
    pub(super) noise: Vec<usize>,
    /// The part that a sudden sound begins with. It may be the one after the last.
    pub(super) sudden: Option<usize>,
    /// Whether the frame is one even part, which is always told finely.
    pub(super) is_whole: bool,
}

/// What the steps of a side are, from the end of the frame that it is told from.
struct Side {
    edge: usize,
    apart: Vec<usize>,
}

impl Grid {
    pub(super) fn read(bits: &mut Bits<'_>) -> Option<Self> {
        let grid = match bits.take(2) {
            0 => Self::even(bits),
            kind => Self::uneven(bits, kind)?,
        };
        let rises = grid.edges.is_sorted_by(|before, after| before < after);
        (rises && grid.is_fine.len() <= MOST_PARTS).then_some(grid)
    }

    fn even(bits: &mut Bits<'_>) -> Self {
        let parts = 1 << bits.take(2);
        let is_fine = bits.flag();
        let edges: Vec<usize> = (0..=parts).map(|part| part * STEPS / parts).collect();
        Self {
            noise: noise(&edges, parts / 2),
            edges,
            is_fine: vec![is_fine; parts],
            sudden: None,
            is_whole: parts == 1,
        }
    }

    fn uneven(bits: &mut Bits<'_>, kind: u32) -> Option<Self> {
        const LAST_MOVES: u32 = 1;
        const FIRST_MOVES: u32 = 2;
        let (first, last) = match kind {
            LAST_MOVES => (Side::still(), Side::read(bits)),
            FIRST_MOVES => (Side::read(bits), Side::still()),
            _ => Side::both(bits),
        };
        let parts = first.apart.len() + last.apart.len() + 1;
        let pointer = bits.take((parts + 1).next_power_of_two().ilog2() as usize) as usize;
        let mut is_fine: Vec<bool> = (0..parts).map(|_| bits.flag()).collect();
        if kind == LAST_MOVES {
            is_fine.reverse();
        }
        let edges = edges(&first, &last);
        let from_start = kind == FIRST_MOVES;
        (pointer <= parts).then(|| Self {
            noise: noise(&edges, middle((parts, pointer), from_start)),
            edges,
            is_fine,
            sudden: sudden((parts, pointer), from_start),
            is_whole: false,
        })
    }
}

impl Side {
    fn still() -> Self {
        Self {
            edge: 0,
            apart: Vec::new(),
        }
    }

    fn read(bits: &mut Bits<'_>) -> Self {
        let edge = bits.take(2) as usize;
        let count = bits.take(2);
        Self {
            edge,
            apart: apart(bits, count),
        }
    }

    fn both(bits: &mut Bits<'_>) -> (Self, Self) {
        let [first, last, before, after] = [(); 4].map(|()| bits.take(2));
        let mut side = |edge: u32, count| Self {
            edge: edge as usize,
            apart: apart(bits, count),
        };
        (side(first, before), side(last, after))
    }
}

fn apart(bits: &mut Bits<'_>, count: u32) -> Vec<usize> {
    (0..count).map(|_| 2 * bits.take(2) as usize + 2).collect()
}

fn edges(first: &Side, last: &Side) -> Vec<usize> {
    let mut edges = vec![first.edge];
    for apart in &first.apart {
        edges.push(edges[edges.len() - 1] + apart);
    }
    let mut from_end = vec![STEPS + last.edge];
    for apart in &last.apart {
        from_end.push(from_end[from_end.len() - 1].saturating_sub(*apart));
    }
    edges.extend(from_end.iter().rev());
    edges
}

fn sudden((parts, pointer): (usize, usize), from_start: bool) -> Option<usize> {
    if from_start {
        pointer.checked_sub(1).filter(|part| *part > 0)
    } else {
        (pointer > 0).then(|| (parts + 1).saturating_sub(pointer))
    }
}

// The part that the second half of the noise begins with.
fn middle((parts, pointer): (usize, usize), from_start: bool) -> usize {
    match (from_start, pointer) {
        (true, 0) => 1,
        (true, 1) | (false, 0 | 1) => parts - 1,
        (true, _) => pointer - 1,
        (false, _) => (parts + 1).saturating_sub(pointer),
    }
}

fn noise(edges: &[usize], middle: usize) -> Vec<usize> {
    match edges {
        [first, .., last] if edges.len() > 2 => {
            let middle = edges.get(middle).copied().unwrap_or(*last);
            vec![*first, middle, *last]
        }
        _ => edges.to_vec(),
    }
}

#[cfg(test)]
mod tests;
