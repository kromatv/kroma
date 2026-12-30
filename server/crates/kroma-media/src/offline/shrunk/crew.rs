//! The threads that make a film smaller. Each reads the next part of it in its turn,
//! and makes it while another one reads.

use std::fs::File;
use std::io::{self, Write};
use std::path::Path;
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use kv1::{Aside, Effort, Part, Parts, Room, Whole};

use super::pace::{Pace, Seen, Weighed, megabits};
use crate::ffmpeg_run::{Broken, Cancel};
use crate::hls::progress;
use crate::offline::light::{Interest, is_held};
use crate::offline::lock;
use crate::{ffmpeg_gate, machine};

const MOST: usize = 8;
/// How many parts wait to be written at most, for each thread. Those that stay as they
/// are take no memory meanwhile, and there may be many between two that do not.
const AHEAD: usize = 16;
const NAP: Duration = Duration::from_millis(250);

/// A film to be made for as long as it is not `gone`, for the phone of `interest`.
pub(super) struct Crew<'a> {
    whole: &'a Arc<Whole>,
    gone: Cancel<'a>,
    interest: Option<Arc<Interest>>,
    hands: usize,
    pace: Mutex<Pace>,
}

/// What came out of it.
#[derive(Default)]
pub(super) struct Made {
    pub(super) bytes: u64,
    /// How many seconds of the film it holds, and how many of them as they were.
    pub(super) seconds: f64,
    pub(super) left: f64,
    /// How long it took, without the time it stood still.
    pub(super) took: Duration,
}

/// A part that was made.
struct Done {
    bytes: Vec<u8>,
    seconds: f64,
    is_smaller: bool,
}

/// Where a part comes from: a thread that makes it smaller, or the film.
enum Place {
    Made(Receiver<Done>),
    Left(Aside, Seen),
}

/// What the threads share. `line` holds where each part comes from, in the order of the
/// film, until the last one was read.
struct Turn {
    parts: Parts,
    line: Option<SyncSender<io::Result<Place>>>,
    clock: Clock,
}

/// The time spent on the film, without what it stood still.
struct Clock {
    begun: Instant,
    rested: Duration,
}

/// A part to be made smaller, and where it goes.
struct Task {
    part: Part,
    seen: Seen,
    effort: Effort,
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
        });
        let mut made = thread::scope(|threads| {
            for _ in 0..self.hands {
                threads.spawn(|| self.work(&turn));
            }
            let writer = threads.spawn(|| self.write(places, (out, folder)));
            let ended = writer.join();
            ended.unwrap_or_else(|_| Err(Broken::Failed("it was not written to its end".to_owned())))
        })?;
        made.took = lock(&turn).clock.time();
        Ok(made)
    }

    /// How long the film takes at most where the phone does not need longer to have it.
    pub(super) fn within(&self) -> Duration {
        lock(&self.pace).within()
    }

    fn work(&self, turn: &Mutex<Turn>) {
        ffmpeg_gate::come_last();
        let mut room = Room::default();
        let next = || self.next(&mut lock(turn));
        while let Some(Task { mut part, seen, effort, place }) = next() {
            let begun = Instant::now();
            let is_smaller = part.shrink(&mut room, effort);
            let (_, pictures) = part.weight();
            let bytes = part.made();
            self.learn((seen, Some(effort)), [pictures, bytes.len()].map(megabits), begun);
            let _ = place.send(Done { bytes, seconds: seen.seconds, is_smaller });
        }
    }

    /// Reads on to the next part to be made smaller.
    fn next(&self, turn: &mut Turn) -> Option<Task> {
        loop {
            let begun = Instant::now();
            self.rest();
            turn.clock.rested += begun.elapsed();
            let part = self.read(turn)?;
            let seen = Seen::of(part.weight());
            let effort = self.effort(seen, turn.clock.time());
            let line = turn.line.as_ref()?;
            if let Some(effort) = effort {
                let (place, done) = sync_channel(1);
                line.send(Ok(Place::Made(done))).ok()?;
                return Some(Task { part, seen, effort, place });
            }
            line.send(Ok(Place::Left(part.set_aside(), seen))).ok()?;
        }
    }

    // With how much effort a part is made smaller, so long after the first was begun.
    fn effort(&self, seen: Seen, after: Duration) -> Option<Effort> {
        let flow = self.interest.as_ref().and_then(|interest| interest.flow());
        let is_film = seen.is_film();
        is_film.then(|| lock(&self.pace).takes(seen, (after, flow)))?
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
        }
        part
    }

    fn rest(&self) {
        while is_held() && !(self.gone)() {
            thread::sleep(NAP);
        }
    }

    // How many megabits the pictures of the part hold once it is made, and all of it.
    fn learn(&self, (part, effort): (Seen, Option<Effort>), now: [f64; 2], begun: Instant) {
        let [pictures, megabits] = now;
        let made = Weighed { part, effort, pictures, megabits };
        if part.is_film() {
            lock(&self.pace).made(&made, begun.elapsed());
        }
    }

    fn taken(&self, place: Place) -> Result<Done, Broken> {
        match place {
            Place::Made(done) => {
                let done = done.recv();
                done.map_err(|_| Broken::Failed("a part was not made".to_owned()))
            }
            Place::Left(aside, seen) => {
                self.rest();
                if (self.gone)() {
                    return Err(Broken::Cancelled);
                }
                let begun = Instant::now();
                let bytes = aside.made()?;
                self.learn((seen, None), [seen.megabits, megabits(bytes.len())], begun);
                Ok(Done { bytes, seconds: seen.seconds, is_smaller: false })
            }
        }
    }

    fn write(
        &self,
        places: Receiver<io::Result<Place>>,
        (mut out, folder): (File, &Path),
    ) -> Result<Made, Broken> {
        ffmpeg_gate::come_last();
        let mut made = Made::default();
        for place in places {
            let done = self.taken(place?)?;
            out.write_all(&done.bytes)?;
            made.add(&done);
            progress::tell(folder, Duration::from_secs_f64(made.seconds));
        }
        if (self.gone)() {
            return Err(Broken::Cancelled);
        }
        let end = self.whole.end()?;
        out.write_all(&end)?;
        made.bytes += end.len() as u64;
        Ok(made)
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

impl Made {
    fn add(&mut self, done: &Done) {
        self.bytes += done.bytes.len() as u64;
        self.seconds += done.seconds;
        if !done.is_smaller {
            self.left += done.seconds;
        }
    }
}

#[cfg(test)]
mod tests;
