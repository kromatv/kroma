//! How fast a phone takes a download that is still being made.

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::Interest;
use crate::offline::{Lane, lock};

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
    lanes: [Carries; Lane::MOST],
    /// When the phone last asked for more, on any of them.
    asked: Instant,
    /// What went out while there was more of it than the phone could take, and all of it.
    full: Lately,
    all: Lately,
}

/// What one lane carries.
#[derive(Default)]
struct Carries {
    /// How far it got.
    sent: f64,
    takers: usize,
    /// The megabits taken since the phone last waited, until the way to it was full.
    filling: Option<f64>,
}

/// Megabits, and the seconds they took.
#[derive(Default)]
struct Lately {
    megabits: f64,
    seconds: f64,
}

/// A phone that takes a download, or a lane of it, until it is dropped.
pub(in crate::offline) struct Taker {
    interest: Arc<Interest>,
    lane: usize,
    /// The megabits it had already, until it asks for more.
    had: Option<f64>,
    handed: Option<(Instant, f64)>,
    counted: Option<Arc<()>>,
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
            lanes: Default::default(),
            asked: Instant::now(),
            full: Lately::default(),
            all: Lately::default(),
        }
    }

    fn joins(&mut self, lane: usize, had: f64) {
        let takers = self.lanes[lane].takers + 1;
        self.lanes[lane] = Carries { sent: had, takers, filling: Some(0.0) };
    }

    fn leaves(&mut self, lane: usize) {
        self.lanes[lane].takers -= 1;
    }

    fn is_full(&self) -> bool {
        self.lanes.iter().all(|lane| lane.takers == 0 || lane.filling.is_none())
    }

    // `waited` is how long the phone kept the megabits waiting, and `since` when those
    // before them were taken.
    fn takes(&mut self, (lane, megabits): (usize, f64), [waited, since]: [Duration; 2]) {
        self.all.add(megabits, since.as_secs_f64());
        if self.is_full() {
            self.full.add(megabits, since.as_secs_f64());
        }
        let lane = &mut self.lanes[lane];
        lane.sent += megabits;
        let filled = lane.filling.map(|filled| filled + megabits);
        lane.filling = filled.filter(|filled| waited <= WAITS && *filled <= HELD_ON_THE_WAY);
    }

    fn flow(&self) -> Flow {
        let while_full = self.full.each_second();
        let may_be = if self.is_full() { 0.0 } else { self.all.each_second() * MAY_BE_FASTER };
        let sent = self.lanes.iter().map(|lane| lane.sent).sum();
        let is_known = while_full > 0.0 || sent > HELD_ON_THE_WAY;
        Flow {
            sent,
            each_second: if is_known { while_full.max(may_be) } else { 0.0 },
        }
    }
}

impl Line {
    fn change(&self, change: impl FnOnce(&mut Carried)) {
        change(lock(&self.0).get_or_insert_with(Carried::new));
    }

    // The phone is gone with its last lane.
    fn leave(&self, counted: &mut Option<Arc<()>>, followers: &Arc<()>) {
        let mut carried = lock(&self.0);
        *counted = None;
        if Arc::strong_count(followers) == 1 {
            *carried = None;
        }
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
            lane: 0,
            had: Some(0.0),
            handed: None,
            counted: Some(counted),
        }
    }

    /// It takes that `lane` alone, and has so many bytes of it already.
    pub(in crate::offline) fn is_on(&mut self, lane: Lane, had: u64) {
        self.lane = lane.nth();
        self.had = Some(had as f64 * 8e-6);
    }

    /// The phone took what it was handed, and asks for more.
    pub(in crate::offline) fn asks(&mut self) {
        let (lane, had, taken) = (self.lane, self.had.take(), self.handed.take());
        self.interest.line.change(|line| {
            had.into_iter().for_each(|had| line.joins(lane, had));
            let since = std::mem::replace(&mut line.asked, Instant::now()).elapsed();
            if let Some((at, megabits)) = taken {
                line.takes((lane, megabits), [at.elapsed(), since]);
            }
        });
    }

    pub(in crate::offline) fn handed(&mut self, bytes: usize) {
        self.handed = Some((Instant::now(), bytes as f64 * 8e-6));
    }

    /// There is nothing to hand it yet.
    pub(in crate::offline) fn waits(&self) {
        self.interest.line.change(|line| line.lanes[self.lane].filling = Some(0.0));
    }
}

impl Drop for Taker {
    fn drop(&mut self) {
        if self.had.is_none() {
            self.interest.line.change(|line| line.leaves(self.lane));
        }
        self.interest.line.leave(&mut self.counted, &self.interest.followers);
    }
}

#[cfg(test)]
mod tests;
