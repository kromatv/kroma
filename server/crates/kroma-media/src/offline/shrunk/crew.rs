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

/// A part that was made, and how many seconds it lasts.
struct Done {
    bytes: Bytes,
    seconds: f64,
}

/// What a part is written from.
enum Bytes {
    Smaller(Vec<u8>),
    Left(Aside),
}

/// Where a part comes from once it was made.
type Place = io::Result<Receiver<Done>>;

/// What the threads share. `line` holds the places of the parts, in the order of the
/// film, until the last one was read.
struct Turn {
    parts: Parts,
    line: Option<SyncSender<Place>>,
    clock: Clock,
}

/// The time spent on the film, without what it stood still.
struct Clock {
    begun: Instant,
    rested: Duration,
}

/// A part to be made, smaller where there is an effort for it, and where it goes.
struct Task {
    part: Part,
    seen: Seen,
    effort: Option<Effort>,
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
        while let Some(Task { part, seen, effort, place }) = next() {
            let bytes = self.made(part, (seen, effort), &mut room);
            let _ = place.send(Done { bytes, seconds: seen.seconds });
        }
    }

    fn made(&self, mut part: Part, how: (Seen, Option<Effort>), room: &mut Room) -> Bytes {
        let begun = Instant::now();
        let is_smaller = how.1.is_some_and(|effort| part.shrink(room, effort));
        let (_, pictures) = part.weight();
        let (weight, bytes) = if is_smaller {
            let bytes = part.made();
            (bytes.len(), Bytes::Smaller(bytes))
        } else {
            let aside = part.set_aside();
            (pictures + aside.weight(), Bytes::Left(aside))
        };
        self.learn(how, [pictures, weight].map(megabits), begun);
        bytes
    }

    /// Reads the next part to be made.
    fn next(&self, turn: &mut Turn) -> Option<Task> {
        let begun = Instant::now();
        self.rest();
        turn.clock.rested += begun.elapsed();
        let part = self.read(turn)?;
        let seen = Seen::of(part.weight());
        let effort = self.effort(seen, turn.clock.time());
        let (place, done) = sync_channel(1);
        turn.line.as_ref()?.send(Ok(done)).ok()?;
        Some(Task { part, seen, effort, place })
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

    fn write(
        &self,
        places: Receiver<Place>,
        (mut out, folder): (File, &Path),
    ) -> Result<Made, Broken> {
        ffmpeg_gate::come_last();
        let mut made = Made::default();
        for place in places {
            let done = place?.recv();
            self.is_wanted()?;
            let done = done.map_err(|_| Broken::Failed("a part was not made".to_owned()))?;
            made.add(done, &mut out)?;
            progress::tell(folder, Duration::from_secs_f64(made.seconds));
        }
        self.is_wanted()?;
        made.put(&self.whole.end()?, &mut out)?;
        Ok(made)
    }

    fn is_wanted(&self) -> Result<(), Broken> {
        if (self.gone)() { Err(Broken::Cancelled) } else { Ok(()) }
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
    fn add(&mut self, done: Done, out: &mut File) -> io::Result<()> {
        self.seconds += done.seconds;
        match done.bytes {
            Bytes::Smaller(bytes) => self.put(&bytes, out),
            Bytes::Left(aside) => {
                self.left += done.seconds;
                self.put(&aside.made()?, out)
            }
        }
    }

    fn put(&mut self, bytes: &[u8], out: &mut File) -> io::Result<()> {
        self.bytes += bytes.len() as u64;
        out.write_all(bytes)
    }
}

#[cfg(test)]
mod tests;
