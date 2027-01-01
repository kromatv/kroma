use super::bands::{Layout, MOST, PerBand};

// How much of a band may change unheard where blocks are long, and short.
const SHARE_LONG: f32 = 0.00126;
const SHARE_SHORT: f32 = 0.0063;
// How much more of it per step of ease, as a share of it and at the least.
const EASE_SHARE: f32 = 0.05;
const EASE_LEAST: f32 = 1.0;

/// What is heard of a frame, for each of its two channels.
pub(super) struct Heard {
    pub(super) energy: [PerBand; 2],
    /// How much of the energy may change without being heard.
    pub(super) allowed: [PerBand; 2],
    /// Whether the channels are the middle and the side there, and not the left
    /// and the right.
    pub(super) is_middle: [bool; MOST],
}

/// How much sound there is in each band: left, right, middle and side.
#[inline(always)]
pub(super) fn energies(lines: [&[f32]; 2], layout: &Layout<'_>) -> [PerBand; 4] {
    let mut energies = [[0f32; MOST]; 4];
    for cell in layout.cells() {
        let mut sums = [0f32; 4];
        for (left, right) in cell.of(lines[0]).zip(cell.of(lines[1])) {
            let [left, right, both] = products(left, right);
            sums[0] += left;
            sums[1] += right;
            sums[2] += (left + right + 2.0 * both) / 4.0;
            sums[3] += (left + right - 2.0 * both) / 4.0;
        }
        for (energies, sum) in energies.iter_mut().zip(sums) {
            energies[cell.index] = sum.max(1e-3);
        }
    }
    energies
}

#[inline(always)]
fn products(left: &[f32], right: &[f32]) -> [f32; 3] {
    let mut sums = [[0f32; 4]; 3];
    for (left, right) in left.as_chunks::<4>().0.iter().zip(right.as_chunks::<4>().0) {
        for at in 0..4 {
            sums[0][at] += left[at] * left[at];
            sums[1][at] += right[at] * right[at];
            sums[2][at] += left[at] * right[at];
        }
    }
    let all = |sums: [f32; 4]| sums[0] + sums[1] + sums[2] + sums[3];
    [all(sums[0]), all(sums[1]), all(sums[2])]
}

impl Heard {
    /// `ease` is how much more than what is not heard may change, to spend fewer
    /// bits. Only a pair has a middle and a side.
    #[inline(always)]
    pub(super) fn of(
        energies: &[PerBand; 4],
        layout: &Layout<'_>,
        (ease, is_pair): (f32, bool),
    ) -> Self {
        let mut heard = Self {
            energy: [energies[0], energies[1]],
            allowed: [[0.0; MOST]; 2],
            is_middle: [false; MOST],
        };
        let sides = heard.allowed.iter_mut().zip(energies);
        for (may_change, energy) in sides.take(1 + usize::from(is_pair)) {
            *may_change = allowed(energy, layout, ease);
        }
        if is_pair {
            heard.choose_middle(energies, layout.count());
        }
        heard
    }

    // Middle and side wherever they take fewer bits.
    fn choose_middle(&mut self, energies: &[PerBand; 4], count: usize) {
        let above = |energy: f32, allowed: f32| (energy / allowed).max(1.0);
        for at in 0..count {
            let [left, right, middle, side] = energies.map(|energy| energy[at]);
            let apart = above(left, self.allowed[0][at]) * above(right, self.allowed[1][at]);
            let least = 0.5 * self.allowed[0][at].min(self.allowed[1][at]);
            if above(middle, least) * above(side, least) < apart {
                self.is_middle[at] = true;
                self.allowed
                    .iter_mut()
                    .for_each(|allowed| allowed[at] = least);
                (self.energy[0][at], self.energy[1][at]) = (middle, side);
            }
        }
    }
}

#[inline(always)]
fn allowed(energy: &PerBand, layout: &Layout<'_>, ease: f32) -> PerBand {
    let share = if layout.groups.len() > 1 {
        SHARE_SHORT
    } else {
        SHARE_LONG
    };
    let mut allowed = energy.map(|energy| energy * share);
    for group in allowed
        .chunks_exact_mut(layout.bands.spans.len())
        .take(layout.groups.len())
    {
        hide(group, layout);
    }
    for cell in layout.cells() {
        let lines = cell.lines() as f32;
        let silence = layout.bands.silence[cell.band] * cell.blocks as f32;
        let each = (allowed[cell.index].max(silence) / lines).sqrt().sqrt();
        let eased = each * (1.0 + ease * EASE_SHARE) + ease * EASE_LEAST;
        allowed[cell.index] = eased * eased * eased * eased * lines;
    }
    allowed
}

// A band hides some of those beside it.
fn hide(group: &mut [f32], layout: &Layout<'_>) {
    for (at, hidden) in layout.bands.above.iter().enumerate() {
        group[at + 1] = group[at + 1].max(group[at] * hidden);
    }
    for (at, hidden) in layout.bands.below.iter().enumerate().rev() {
        group[at] = group[at].max(group[at + 1] * hidden);
    }
}
