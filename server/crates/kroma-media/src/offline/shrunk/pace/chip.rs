//! Which parts of a film the video chip draws, while the threads make the others smaller:
//! those that spare the phone and the threads the most, as many as it has time for.

use super::Seen;
use super::saves::Weighs;

/// How many seconds of film wait for the chip at most, for the film not to wait for them.
const MOST_WAITING: f64 = 60.0;
/// A part right after one that is drawn needs no more than so much of what others do, for
/// a scene not to be cut in many.
const GOES_ON: f64 = 0.7;

/// What the chip does.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(in crate::offline::shrunk) struct Chip {
    /// How many seconds of film it draws each second.
    pub(in crate::offline::shrunk) speed: f64,
    /// How many megabits a second of film has then.
    pub(in crate::offline::shrunk) megabits: f64,
    /// How many seconds of film wait for it.
    pub(in crate::offline::shrunk) waiting: f64,
}

/// The least a part has to gain for it to be drawn on the chip, in megabits for each
/// second of it.
pub(super) struct Bar {
    least: f64,
    /// How much of the film the chip has time for, from 0 on.
    share: f64,
    goes_on: bool,
}

impl Chip {
    /// What is gained where the chip draws `part`, for each second of it: the megabits it
    /// has less, and those the work it spares saves elsewhere.
    pub(super) fn gain(&self, part: &Seen, weighs: Weighs) -> f64 {
        (weighs.megabits + weighs.price * weighs.work) / part.seconds - self.megabits
    }
}

impl Bar {
    /// Nothing is drawn before some of the film is known.
    pub(super) const HIGHEST: Self = Self {
        least: f64::INFINITY,
        share: 0.0,
        goes_on: false,
    };

    pub(super) fn is_over(&self, gain: f64) -> bool {
        gain > self.least
    }

    /// How many of the parts over it are drawn, from 0 to 1, where they are so much of the
    /// film.
    pub(super) fn share_of(&self, over: f64) -> f64 {
        (self.share / over.max(f64::EPSILON)).min(1.0)
    }

    /// Whether the chip draws the next part, which gains so much.
    pub(super) fn draws(&mut self, gain: f64, chip: &Chip) -> bool {
        let least = if chip.waiting <= 0.0 {
            0.0
        } else if self.goes_on {
            self.least * GOES_ON
        } else {
            self.least
        };
        let is_known = self.least.is_finite();
        self.goes_on = is_known && gain > least && chip.waiting < MOST_WAITING;
        self.goes_on
    }

    /// Puts it where the parts over it are the `share` of the film the chip has time for.
    /// `parts` are the gain and the seconds of each that was seen.
    pub(super) fn put(&mut self, mut parts: Vec<(f64, f64)>, share: f64) {
        self.share = share.max(0.0);
        parts.sort_by(|one, other| other.0.total_cmp(&one.0));
        let mut room = self.share * parts.iter().map(|(_, seconds)| seconds).sum::<f64>();
        let first_out = parts.iter().find(|(_, seconds)| {
            room -= seconds;
            room < 0.0
        });
        self.least = first_out.map_or(0.0, |(gain, _)| gain.max(0.0));
    }
}
