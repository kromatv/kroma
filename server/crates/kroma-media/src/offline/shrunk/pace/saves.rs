//! What the work on a film takes and saves, as the parts made so far tell.

use kv1::Effort;

use super::Seen;

/// For how many seconds of work what it took is remembered.
const REMEMBERED: f64 = 120.0;

/// What so much of something took.
#[derive(Default)]
pub(super) struct Took {
    pub(super) of: f64,
    pub(super) took: f64,
}

/// The megabits an effort saved, and of how many.
#[derive(Default)]
pub(super) struct Saved {
    pub(super) megabits: f64,
    pub(super) of: f64,
}

/// What the efforts save, from 0 to 1.
#[derive(Clone, Copy)]
pub(super) struct Saves {
    pub(super) less: f64,
    pub(super) more: f64,
}

/// What a part weighs once the threads are done with it, the work that is, and what a unit
/// of work saves elsewhere.
#[derive(Clone, Copy)]
pub(super) struct Weighs {
    pub(super) megabits: f64,
    pub(super) work: f64,
    pub(super) price: f64,
}

impl Took {
    pub(super) fn add(&mut self, of: f64, took: f64) {
        self.of += of;
        self.took += took;
    }

    /// The same for work, which forgets what was before: something else may take a part of
    /// the machine, or give it back.
    pub(super) fn add_work(&mut self, of: f64, took: f64) {
        let kept = (-took / REMEMBERED).exp();
        self.of *= kept;
        self.took *= kept;
        self.add(of, took);
    }

    pub(super) fn each(&self) -> f64 {
        self.took / self.of.max(f64::EPSILON)
    }
}

impl Saved {
    // Taken from most films until enough of this one is known.
    pub(super) fn share(&self, usual: f64) -> f64 {
        const TELLS: f64 = 100.0;
        (self.megabits + usual * TELLS) / (self.of + TELLS)
    }
}

impl Saves {
    pub(super) fn of(self, effort: Option<Effort>) -> f64 {
        match effort {
            Some(Effort::Less) => self.less,
            Some(Effort::More) => self.more,
            None => 0.0,
        }
    }

    // What `part` weighs, and the work it is, with the effort worth the most.
    pub(super) fn weighed(self, part: &Seen, price: f64) -> Weighs {
        let effort = self.best(part, price);
        Weighs {
            megabits: part.megabits * (1.0 - self.of(effort)),
            work: effort.map_or(0.0, |effort| part.work(effort)),
            price,
        }
    }

    // The effort worth the most where a unit of work has to save `price` megabits.
    pub(super) fn best(self, part: &Seen, price: f64) -> Option<Effort> {
        let gain = |effort| self.of(Some(effort)) * part.megabits - price * part.work(effort);
        let [less, more] = [Effort::Less, Effort::More].map(gain);
        let effort = if more > less { Effort::More } else { Effort::Less };
        (less.max(more) > 0.0).then_some(effort)
    }
}
