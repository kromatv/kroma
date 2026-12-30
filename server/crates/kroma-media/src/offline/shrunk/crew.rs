//! The threads that make a film smaller. Each reads the next part of it in its turn,
//! and makes it while another one reads.

use std::fs::File;
use std::io::{self, Write};
use std::path::Path;
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use kv1::{Part, Parts, Room, Whole};

use super::pace::{Pace, Seen};
use crate::ffmpeg_run::{Broken, Cancel};
use crate::hls::progress;
use crate::offline::light::is_held;
use crate::offline::lock;
use crate::{ffmpeg_gate, machine};

const MOST: usize = 8;
/// How many parts wait to be written at most, for each thread.
const AHEAD: usize = 2;
const NAP: Duration = Duration::from_millis(250);

/// A film to be made for as long as it is not `gone`.
pub(super) struct Crew<'a> {
    whole: &'a Arc<Whole>,
    gone: Cancel<'a>,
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

/// What the threads share. `line` holds where each part comes, in the order of the
/// film, until the last one was read.
struct Turn {
    parts: Parts,
    line: Option<SyncSender<io::Result<Receiver<Done>>>>,
    clock: Clock,
}

/// The time spent on the film, without what it stood still.
struct Clock {
    begun: Instant,
    rested: Duration,
}

/// A part to be made, whether it is to be smaller, and where it goes.
struct Task {
    part: Part,
    is_taken: bool,
    place: SyncSender<Done>,
}

impl<'a> Crew<'a> {
    pub(super) fn new(whole: &'a Arc<Whole>, gone: Cancel<'a>) -> Self {
        let hands = machine::cores().clamp(1, MOST);
        Self {
            whole,
            gone,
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
            self.write(places, (out, folder))
        })?;
        made.took = lock(&turn).clock.time();
        Ok(made)
    }

    fn work(&self, turn: &Mutex<Turn>) {
        ffmpeg_gate::come_last();
        let mut room = Room::default();
        let next = || self.next(&mut lock(turn));
        while let Some(task) = next() {
            let _ = task.place.send(self.done(task.part, task.is_taken, &mut room));
        }
    }

    fn next(&self, turn: &mut Turn) -> Option<Task> {
        self.rest(&mut turn.clock);
        let read = if (self.gone)() { Ok(None) } else { turn.parts.read() };
        let line = turn.line.as_ref()?;
        let part = match read {
            Ok(Some(part)) => part,
            Ok(None) => {
                turn.line = None;
                return None;
            }
            Err(error) => {
                let _ = line.send(Err(error));
                turn.line = None;
                return None;
            }
        };
        let seen = Seen::of(part.weight());
        let (place, done) = sync_channel(1);
        line.send(Ok(done)).ok()?;
        let is_taken = seen.is_film() && lock(&self.pace).takes(seen, turn.clock.time());
        Some(Task {
            part,
            is_taken,
            place,
        })
    }

    fn rest(&self, clock: &mut Clock) {
        let begun = Instant::now();
        while is_held() && !(self.gone)() {
            thread::sleep(NAP);
        }
        clock.rested += begun.elapsed();
    }

    fn done(&self, mut part: Part, is_taken: bool, room: &mut Room) -> Done {
        let begun = Instant::now();
        let seen = Seen::of(part.weight());
        let is_smaller = is_taken && part.shrink(room);
        let bytes = part.made();
        if seen.is_film() {
            lock(&self.pace).made((seen, is_smaller), begun.elapsed());
        }
        Done {
            bytes,
            seconds: seen.seconds,
            is_smaller,
        }
    }

    fn write(
        &self,
        places: Receiver<io::Result<Receiver<Done>>>,
        (mut out, folder): (File, &Path),
    ) -> Result<Made, Broken> {
        let mut made = Made::default();
        for place in places {
            let done = place?.recv().map_err(|_| Broken::Failed("a part was not made".to_owned()))?;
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
