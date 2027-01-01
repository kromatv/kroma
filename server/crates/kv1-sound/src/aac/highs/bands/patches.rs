use std::ops::Range;

/// Bands that are made from as many of the low notes, and from which on those are.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(in crate::aac::highs) struct Patch {
    pub(in crate::aac::highs) from: usize,
    pub(in crate::aac::highs) to: Range<usize>,
}

/// What the bands from `first` on are made from. `finest` are all that the track has, from
/// the highest of the low notes on.
pub(super) fn patches(finest: &[usize], first: usize, rate: u32) -> Option<Vec<Patch>> {
    // One more than the standard has, as some of its own makers' tracks do.
    const MOST: usize = 6;
    const LEAST: usize = 3;
    // The band that 16 kHz is in, which a patch is best ended at.
    const GOAL: f32 = 2.048e6;
    let top = finest.len() - 1;
    let goal = (GOAL / rate as f32).round() as usize;
    let mut until = finest.partition_point(|edge| *edge < goal).min(top);
    let (mut made, mut reach) = (first, finest[0]);
    let mut patches: Vec<Patch> = Vec::new();
    while made < finest[top] && patches.len() <= MOST {
        let (end, odd) = highest(&finest[..=until], reach);
        if end > made {
            let from = (finest[0] - odd).checked_sub(end - made)?;
            let to = made..end;
            patches.push(Patch { from, to });
            (made, reach) = (end, end);
        } else {
            reach = first;
        }
        if finest[until] - end < LEAST {
            until = top;
        }
    }
    let is_thin = patches.last().is_some_and(|last| last.to.len() < LEAST);
    if is_thin && patches.len() > 1 {
        patches.pop();
    }
    (patches.len() <= MOST).then_some(patches)
}

// The highest edge that the low notes reach from `reach` on, and whether they are taken
// from one band further down for odd ones to stay odd.
fn highest(finest: &[usize], reach: usize) -> (usize, usize) {
    let lowest = finest[0];
    let each = finest.iter().rev().map(|edge| (*edge, (edge + lowest) % 2));
    let mut within = each.filter(|(edge, odd)| edge + odd < lowest + reach);
    within.next().unwrap_or((lowest, 0))
}
