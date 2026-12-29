//! In how many blocks of a frame the exponents of a channel are told again.

use super::super::channel::LINES;
use super::exponents::{Exponents, cost, louder};
use super::{BLOCKS, Voice};

/// What it costs to tell a line one halving too few, in quarters of a bit. Not
/// a whole bit, for lines that are not heard are told nothing of.
const QUARTERS: u32 = 3;

/// The strategies a run of blocks can be told by.
const FINE: u8 = 1;
const COARSEST: u8 = 3;

/// The cheapest way to tell the blocks before one: what it costs, and the first
/// block and the strategy of the last run.
#[derive(Clone, Copy, Default)]
struct Way {
    cost: i64,
    first: usize,
    strategy: u8,
}

pub(super) fn choose(voice: &mut Voice, is_bass: bool) {
    let coarsest = if is_bass { FINE } else { COARSEST };
    let mut ways = [None; BLOCKS + 1];
    ways[0] = Some(Way::default());
    for first in 0..BLOCKS {
        let before = ways[first].map_or(0, |way: Way| way.cost);
        let mut shared = [u8::MAX; LINES];
        for last in first..BLOCKS {
            louder(&mut shared, &voice.exponents[last]);
            let kept = kept(&shared, voice.end);
            for strategy in FINE..=coarsest {
                let lasting = (last + 1 - first) as i64;
                let saved = lasting * i64::from(kept[usize::from(strategy - FINE)]);
                let told = i64::from(cost(strategy, is_bass)) * 4;
                let way = Way {
                    cost: before + told - saved * i64::from(QUARTERS),
                    first,
                    strategy,
                };
                let held = &mut ways[last + 1];
                if held.is_none_or(|held| way.cost < held.cost) {
                    *held = Some(way);
                }
            }
        }
    }
    voice.strategies = strategies(&ways);
}

fn strategies(ways: &[Option<Way>; BLOCKS + 1]) -> [u8; BLOCKS] {
    let mut strategies = [0; BLOCKS];
    let mut end = BLOCKS;
    while let Some(way) = ways[end].filter(|_| end > 0) {
        strategies[way.first] = way.strategy;
        end = way.first;
    }
    strategies
}

// How often the lines are halved in all, told one by one, by twos and by fours.
#[inline(always)]
fn kept(shared: &Exponents, end: usize) -> [u32; 3] {
    let first = u32::from(shared[0]);
    let (fours, _) = shared[1..end].as_chunks::<4>();
    let mut kept = [first; 3];
    for [a, b, c, d] in fours {
        let (one, other) = (a.min(b), c.min(d));
        kept[0] += u32::from(*a) + u32::from(*b) + u32::from(*c) + u32::from(*d);
        kept[1] += 2 * (u32::from(*one) + u32::from(*other));
        kept[2] += 4 * u32::from(*one.min(other));
    }
    kept
}
