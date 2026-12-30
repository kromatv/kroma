//! The threads that make a film smaller. Each reads the next part of it in its turn,
//! and makes it while another one reads.

use std::fs::File;
use std::io::{self, Write};
use std::path::Path;
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use kv1::{Aside, Part, Parts, Room, Whole};

use super::pace::{Pace, Seen};
use crate::ffmpeg_run::{Broken, Cancel};
use crate::hls::progress;
use crate::offline::light::is_held;
use crate::offline::lock;
use crate::{ffmpeg_gate, machine};

const MOST: usize = 8;
/// How many parts wait to be written at most, for each thread. Those that stay as they
/// are take no memory meanwhile, and there may be many between two that do not.
const AHEAD: usize = 16;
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
            let writer = threads.spawn(|| self.write(places, (out, folder)));
            let ended = writer.join();
            ended.unwrap_or_else(|_| Err(Broken::Failed("it was not written to its end".to_owned())))
        })?;
        made.took = lock(&turn).clock.time();
        Ok(made)
    }

    fn work(&self, turn: &Mutex<Turn>) {
        ffmpeg_gate::come_last();
        let mut room = Room::default();
        let next = || self.next(&mut lock(turn));
        while let Some(Task { mut part, seen, place }) = next() {
            let begun = Instant::now();
            let is_smaller = part.shrink(&mut room);
            let _ = place.send(self.done((seen, is_smaller), part.made(), begun));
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
            let is_taken = seen.is_film() && lock(&self.pace).takes(seen, turn.clock.time());
            let line = turn.line.as_ref()?;
            if is_taken {
                let (place, done) = sync_channel(1);
                line.send(Ok(Place::Made(done))).ok()?;
                return Some(Task { part, seen, place });
            }
            line.send(Ok(Place::Left(part.set_aside(), seen))).ok()?;
        }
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

    fn done(&self, (seen, is_smaller): (Seen, bool), bytes: Vec<u8>, begun: Instant) -> Done {
        if seen.is_film() {
            lock(&self.pace).made((seen, is_smaller), begun.elapsed());
        }
        Done {
            bytes,
            seconds: seen.seconds,
            is_smaller,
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
                Ok(self.done((seen, false), aside.made()?, begun))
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
mod tests {
    use kv1::{Film, Wanted};

    use super::*;
    use crate::offline::tests::shrunk::{film, weight_of};

    #[test]
    fn a_machine_without_the_time_leaves_most_of_a_film_as_it_is() {
        let dir = kroma_testing::temp_dir("offline-shrunk-crew");
        let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
        let opened = Film::open(&input, &[(0, Wanted::Kept)]).expect("a film read here");
        let whole = Whole::smaller(opened, Vec::new()).expect("a film made smaller here");
        let crew = Crew {
            pace: Mutex::new(Pace::new(whole.seconds(), 0)),
            ..Crew::new(&whole, &|| false)
        };
        let at = dir.path().join("film.mp4");

        let made = crew.make(File::create(&at).unwrap(), dir.path()).unwrap();

        assert_eq!(made.bytes, std::fs::metadata(&at).unwrap().len());
        assert!((made.seconds - whole.seconds()).abs() < 0.1, "{}", made.seconds);
        assert!(made.left > made.seconds * 0.6, "{} of {}", made.left, made.seconds);
        let [small, large] = [&at, &input].map(|film| weight_of(film, "v:0"));
        assert!(small < large && small * 10 > large * 6, "{small} of {large}");
        assert_eq!(weight_of(&at, "a:0"), weight_of(&input, "a:0"));
    }
}
