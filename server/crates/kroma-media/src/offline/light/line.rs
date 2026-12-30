//! How fast a phone takes a download that is still being made.

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::Interest;
use crate::offline::lock;

/// How many megabits the machines on the way to a phone hold. They are taken at once and
/// say nothing of its connection.
const HELD_ON_THE_WAY: f64 = 128.0;
/// The phone keeps its download waiting for that long once those are full.
const WAITS: Duration = Duration::from_millis(4);
/// How many megabits tell how fast they went, or how many seconds.
const TELL: [f64; 2] = [64.0, 1.0];
/// For how many seconds what went out is remembered.
const REMEMBERED: f64 = 20.0;
/// A phone that waits for its download may take it so much faster.
const MAY_BE_FASTER: f64 = 1.25;

/// How far the phone got, in megabits, and how many it takes a second: 0 until that is
/// known.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(in crate::offline) struct Flow {
    pub(in crate::offline) sent: f64,
    pub(in crate::offline) each_second: f64,
}

/// The connection to a phone, as its last seconds show it.
#[derive(Default)]
pub(super) struct Line(Mutex<Option<Carried>>);

struct Carried {
    sent: f64,
    /// What went out while there was more of it than the phone could take, and all of it.
    full: Lately,
    all: Lately,
    /// The megabits taken since the phone last waited, until the way to it was full.
    filling: Option<f64>,
}

/// Megabits, and the seconds they took.
#[derive(Default)]
struct Lately {
    megabits: f64,
    seconds: f64,
}

/// A phone that takes a download, until it is dropped.
pub(in crate::offline) struct Taker {
    interest: Arc<Interest>,
    asked: Instant,
    handed: Option<(Instant, f64)>,
    _counted: Arc<()>,
}

impl Lately {
    fn add(&mut self, megabits: f64, seconds: f64) {
        let kept = (-seconds / REMEMBERED).exp();
        self.megabits = self.megabits * kept + megabits;
        self.seconds = self.seconds * kept + seconds;
    }

    fn each_second(&self) -> f64 {
        let tells = self.megabits > TELL[0] || self.seconds > TELL[1];
        if tells { self.megabits / self.seconds.max(f64::EPSILON) } else { 0.0 }
    }
}

impl Carried {
    fn new() -> Self {
        Self {
            sent: 0.0,
            full: Lately::default(),
            all: Lately::default(),
            filling: Some(0.0),
        }
    }

    // `waited` is how long the phone kept the megabits waiting, and `since` when those
    // before them were taken.
    fn takes(&mut self, megabits: f64, [waited, since]: [Duration; 2]) {
        self.sent += megabits;
        self.all.add(megabits, since.as_secs_f64());
        match &mut self.filling {
            None => self.full.add(megabits, since.as_secs_f64()),
            Some(filled) => {
                *filled += megabits;
                let is_full = waited > WAITS || *filled > HELD_ON_THE_WAY;
                self.filling = self.filling.filter(|_| !is_full);
            }
        }
    }

    fn flow(&self) -> Flow {
        let while_full = self.full.each_second();
        let may_be = self.filling.map_or(0.0, |_| self.all.each_second() * MAY_BE_FASTER);
        let is_known = while_full > 0.0 || self.sent > HELD_ON_THE_WAY;
        Flow {
            sent: self.sent,
            each_second: if is_known { while_full.max(may_be) } else { 0.0 },
        }
    }
}

impl Line {
    fn change(&self, change: impl FnOnce(&mut Carried)) {
        change(lock(&self.0).get_or_insert_with(Carried::new));
    }

    fn forget(&self) {
        *lock(&self.0) = None;
    }

    /// `None` where no phone takes the download.
    pub(super) fn flow(&self) -> Option<Flow> {
        lock(&self.0).as_ref().map(Carried::flow)
    }
}

impl Taker {
    pub(super) fn of(interest: Arc<Interest>, counted: Arc<()>) -> Self {
        Self {
            interest,
            asked: Instant::now(),
            handed: None,
            _counted: counted,
        }
    }

    /// The phone took what it was handed, and asks for more.
    pub(in crate::offline) fn asks(&mut self) {
        let since = self.asked.elapsed();
        self.asked = Instant::now();
        let taken = self.handed.take();
        self.interest.line.change(|line| {
            if let Some((at, megabits)) = taken {
                line.takes(megabits, [at.elapsed(), since]);
            }
        });
    }

    pub(in crate::offline) fn handed(&mut self, bytes: usize) {
        self.handed = Some((Instant::now(), bytes as f64 * 8e-6));
    }

    /// There is nothing to hand it yet.
    pub(in crate::offline) fn waits(&self) {
        self.interest.line.change(|line| line.filling = Some(0.0));
    }
}

impl Drop for Taker {
    fn drop(&mut self) {
        self.interest.line.forget();
    }
}

#[cfg(test)]
mod tests;
