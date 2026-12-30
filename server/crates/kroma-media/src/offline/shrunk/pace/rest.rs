//! What is left of a film to be made.

use super::chip::Chip;
use super::saves::Took;

/// Some of the film: how many seconds, the time they take, and what they weigh then.
#[derive(Default)]
pub(super) struct Rest {
    pub(super) seconds: f64,
    pub(super) time: f64,
    pub(super) megabits: f64,
}

impl Rest {
    pub(super) fn drawn(seconds: f64, (other, chip): (&Took, &Chip)) -> Self {
        Self {
            seconds,
            time: seconds * other.each(),
            megabits: seconds * chip.megabits,
        }
    }

    pub(super) fn add(&mut self, other: &Self) {
        self.seconds += other.seconds;
        self.time += other.time;
        self.megabits += other.megabits;
    }

    pub(super) fn times(&self, share: f64) -> Self {
        Self {
            seconds: self.seconds * share,
            time: self.time * share,
            megabits: self.megabits * share,
        }
    }
}
