//! The threads that make a film smaller. Each reads the next part of it in its turn,
//! and makes it while another one reads.

mod written;

use std::fs::File;
use std::path::Path;
use std::sync::mpsc::{SyncSender, sync_channel};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use kv1::{Part, Parts, Room, Whole};

use super::pace::{Now, Pace, Seen, Way, Weighed, megabits};
use super::scenes::{AT_ONCE, Answer, Scenes};
use crate::ffmpeg_run::{Broken, Cancel};
use crate::offline::light::{Chip, Interest, is_held};
use crate::offline::lock;
use crate::{ffmpeg_gate, machine};
use written::{Bytes, Done, Made, Place, Written};

const MOST: usize = 8;
/// How many parts wait to be written at most, for each thread. Those that stay as they
/// are hold only their sound meanwhile, and there may be many between two that do not.
const AHEAD: usize = 16;
const NAP: Duration = Duration::from_millis(250);

/// A film to be made for as long as it is not `gone`, for the phone of `interest`.
pub(super) struct Crew<'a> {
    whole: &'a Arc<Whole>,
    gone: Cancel<'a>,
    interest: Option<Arc<Interest>>,
    hands: usize,
    pace: Mutex<Pace>,
    scenes: Option<Scenes<'a>>,
}

/// What the threads share. `line` holds the places of the parts, in the order of the
/// film, until the last one was read.
struct Turn {
    parts: Parts,
    line: Option<SyncSender<Place>>,
    clock: Clock,
    /// Whether the last part was one for the chip.
    is_drawn: bool,
}

/// The time spent on the film, without what it stood still.
struct Clock {
    begun: Instant,
    rested: Duration,
}

/// A part to be made, how, and where it goes.
struct Task {
    part: Part,
    seen: Seen,
    way: Way,
    /// Whether the chip draws the part before it.
    is_after: bool,
    answer: Option<Answer>,
    place: SyncSender<Done>,
}

impl<'a> Crew<'a> {
    pub(super) fn new(
        whole: &'a Arc<Whole>,
        interest: Option<Arc<Interest>>,
        gone: Cancel<'a>,
    ) -> Self {
        let hands = machine::cores().clamp(1, MOST);
        Self {
            whole,
            gone,
            interest,
            hands,
            pace: Mutex::new(Pace::new(whole.seconds(), hands)),
            scenes: None,
        }
    }

    /// Has the video chip draw some scenes of it.
    pub(super) fn beside(self, chip: Option<Chip<'a>>) -> Self {
        Self {
            scenes: chip.map(Scenes::new),
            ..self
        }
    }

    /// Writes the film into `out`, and how far that got into the `folder` of the
    /// work.
    pub(super) fn make(&self, out: File, folder: &Path) -> Result<Made, Broken> {
        let (line, places) = sync_channel(AHEAD * self.hands);
        let turn = Mutex::new(Turn {
            parts: self.whole.from(0)?.0,
            line: Some(line),
            clock: Clock::new(),
            is_drawn: false,
        });
        let written = Written::new(self.whole, out, self.gone);
        let mut made = thread::scope(|threads| {
            for scenes in self.scenes.iter().flat_map(|scenes| [scenes; AT_ONCE]) {
                threads.spawn(|| scenes.work());
            }
            let work = |_| threads.spawn(|| self.work(&turn));
            let hands: Vec<_> = (0..self.hands).map(work).collect();
            let writer = threads.spawn(|| written.all(places, (self.whole, folder)));
            hands.into_iter().for_each(|hand| drop(hand.join()));
            self.end_scenes();
            let ended = writer.join();
            ended.unwrap_or_else(|_| Err(Broken::Failed("it was not written to its end".to_owned())))
        })?;
        made.took = lock(&turn).clock.time();
        Ok(made)
    }

    fn end_scenes(&self) {
        self.scenes.iter().for_each(Scenes::end);
    }

    /// How long the film takes at most where the phone does not need longer to have it.
    pub(super) fn within(&self) -> Duration {
        lock(&self.pace).within()
    }

    fn work(&self, turn: &Mutex<Turn>) {
        ffmpeg_gate::come_last();
        let mut room = Room::default();
        let next = || self.next(&mut lock(turn));
        while let Some(task) = next() {
            let (place, seconds) = (task.place.clone(), task.seen.seconds);
            let bytes = self.made(task, &mut room);
            let _ = place.send(Done { bytes, seconds });
        }
    }

    fn made(&self, task: Task, room: &mut Room) -> Bytes {
        let begun = Instant::now();
        let Task { mut part, seen, way, .. } = task;
        let is_smaller = way.effort().is_some_and(|effort| part.shrink(room, effort));
        let (_, pictures) = part.weight();
        let (weights, bytes) = if is_smaller {
            let ready = part.ready();
            let weights = [pictures, ready.weight()];
            let bytes = if task.is_after {
                Bytes::After(ready)
            } else {
                Bytes::Smaller(ready.made())
            };
            (weights, bytes)
        } else {
            let aside = part.set_aside();
            let sound = aside.weight();
            if way == Way::Drawn {
                ([0, sound], Bytes::Drawn(aside, task.answer))
            } else {
                ([pictures, pictures + sound], Bytes::Left(aside))
            }
        };
        self.learn((seen, way), weights.map(megabits), begun);
        bytes
    }

    /// Reads the next part to be made.
    fn next(&self, turn: &mut Turn) -> Option<Task> {
        let begun = Instant::now();
        self.rest();
        turn.clock.rested += begun.elapsed();
        let part = self.read(turn)?;
        let seen = Seen::of(part.weight());
        let way = self.way(seen, turn.clock.time());
        let answer = self.scene_of(&part, (seen, way));
        let is_after = std::mem::replace(&mut turn.is_drawn, way == Way::Drawn);
        let (place, done) = sync_channel(1);
        turn.line.as_ref()?.send(Ok(done)).ok()?;
        Some(Task { part, seen, way, is_after, answer, place })
    }

    // What becomes of a part, so long after the first was begun.
    fn way(&self, seen: Seen, after: Duration) -> Way {
        if !seen.is_film() {
            return Way::Left;
        }
        let now = Now {
            after,
            flow: self.interest.as_ref().and_then(|interest| interest.flow()),
            chip: self.scenes.as_ref().and_then(Scenes::pace),
        };
        lock(&self.pace).takes(seen, &now)
    }

    // Where the scene comes from that begins with `part`, if one does.
    fn scene_of(&self, part: &Part, (seen, way): (Seen, Way)) -> Option<Answer> {
        let scenes = self.scenes.as_ref()?;
        if way == Way::Drawn {
            return scenes.draw(part.times(), seen.seconds);
        }
        scenes.cut();
        None
    }

    /// The next part, or `None` once there is none left or none is wanted any more.
    fn read(&self, turn: &mut Turn) -> Option<Part> {
        let read = if (self.gone)() { Ok(None) } else { turn.parts.read() };
        let part = read.unwrap_or_else(|error| {
            let line = turn.line.as_ref();
            let _ = line.map(|line| line.send(Err(error)));
            None
        });
        if part.is_none() {
            turn.line = None;
            self.end_scenes();
        }
        part
    }

    fn rest(&self) {
        while is_held() && !(self.gone)() {
            thread::sleep(NAP);
        }
    }

    // How many megabits the pictures of the part hold once it is made, and all of it.
    fn learn(&self, (part, way): (Seen, Way), now: [f64; 2], begun: Instant) {
        let [pictures, megabits] = now;
        let made = Weighed { part, effort: way.effort(), pictures, megabits };
        if part.is_film() {
            lock(&self.pace).made(&made, begun.elapsed());
        }
    }
}

impl Clock {
    fn new() -> Self {
        Self {
            begun: Instant::now(),
            rested: Duration::ZERO,
        }
    }

    fn time(&self) -> Duration {
        self.begun.elapsed().saturating_sub(self.rested)
    }
}

#[cfg(test)]
mod tests;
