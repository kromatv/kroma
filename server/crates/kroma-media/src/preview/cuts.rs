use super::levels::Levels;
use super::window::RATE;

/// A scene opens in the first six seconds of a window.
pub(super) const LATEST: usize = 6 * RATE;
pub(super) const LONGEST_SCENE: usize = 14 * RATE;
const SHORTEST_SCENE: usize = 9 * RATE;
const USUAL_SCENE: usize = 23 * RATE / 2;
const GLIMPSE: usize = RATE;
const JUMP: f32 = 18.0;
const JUMP_OVER_USUAL: f32 = 3.0;
const ON_A_CUT: f32 = 0.3;
const A_SECOND_OFF: f32 = 0.1;

/// Where a scene opens and where it ends, in pictures of the window.
pub(super) type Edges = (usize, usize);

/// Tells where the scenes of a window may open and end: on the film's own cuts or in
/// the middle of a shot, never on a glimpse of one, and rather in a pause than in the
/// middle of a word.
pub(super) struct Cutter<'a> {
    levels: &'a Levels,
    cuts: Vec<usize>,
    pictures: usize,
}

impl<'a> Cutter<'a> {
    /// `moved` is how much each picture differs from the one before.
    pub fn new(moved: &[f32], levels: &'a Levels) -> Self {
        Self {
            levels,
            cuts: cuts(moved),
            pictures: moved.len() + 1,
        }
    }

    pub fn scenes(&self) -> Vec<Edges> {
        let from = std::iter::once(0).chain(self.cuts.iter().copied());
        let until = self.cuts.iter().copied().chain([self.pictures]);
        let opens = from.zip(until).filter_map(|(from, until)| {
            let within = from..=until.checked_sub(GLIMPSE)?.min(LATEST);
            highest(within, |at| self.opening(at))
        });
        opens.filter_map(|opens| Some((opens, self.end(opens)?))).collect()
    }

    /// How well a scene is cut, from 0 for one that opens and ends in the middle of a
    /// word and of a shot.
    pub fn worth(&self, (opens, ends): Edges) -> f32 {
        (self.opening(opens) + self.ending(ends)) / 2.0
    }

    fn end(&self, opens: usize) -> Option<usize> {
        let fits = opens + SHORTEST_SCENE..=(opens + LONGEST_SCENE).min(self.pictures);
        let off = |at: usize| (opens + USUAL_SCENE).abs_diff(at) as f32 / RATE as f32;
        highest(fits.filter(|at| self.shows_no_glimpse(*at)), |at| {
            self.ending(at) - A_SECOND_OFF * off(at)
        })
    }

    fn shows_no_glimpse(&self, ends: usize) -> bool {
        let last = self.cuts.iter().rev().find(|cut| **cut <= ends);
        last.is_none_or(|cut| *cut == ends || ends - cut >= GLIMPSE)
    }

    fn opening(&self, at: usize) -> f32 {
        self.levels.calm(at..at + 3) + self.on_a_cut(at)
    }

    fn ending(&self, at: usize) -> f32 {
        self.levels.calm(at.saturating_sub(1)..at + 4) + self.on_a_cut(at)
    }

    fn on_a_cut(&self, at: usize) -> f32 {
        if self.cuts.contains(&at) { ON_A_CUT } else { 0.0 }
    }
}

// The first of those `worth` the most.
fn highest(places: impl Iterator<Item = usize>, worth: impl Fn(usize) -> f32) -> Option<usize> {
    places
        .map(|at| (at, worth(at)))
        .reduce(|best, next| if next.1 > best.1 { next } else { best })
        .map(|(at, _)| at)
}

fn cuts(moved: &[f32]) -> Vec<usize> {
    let jump = JUMP.max(JUMP_OVER_USUAL * usual(moved));
    let jumps = moved.iter().enumerate().filter(|(_, step)| **step > jump);
    jumps.map(|(index, _)| index + 1).collect()
}

fn usual(moved: &[f32]) -> f32 {
    let mut sorted = moved.to_vec();
    sorted.sort_by(f32::total_cmp);
    sorted.get(sorted.len() / 2).copied().unwrap_or_default()
}

#[cfg(test)]
mod tests;
