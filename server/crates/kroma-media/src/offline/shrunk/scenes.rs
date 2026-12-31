//! The scenes of a film the video chip draws while the threads make its other parts
//! smaller. The parts that follow each other are drawn at once: a chip needs a while to
//! begin.

use std::sync::Mutex;
use std::sync::mpsc::{Receiver, Sender, SyncSender, channel, sync_channel};
use std::time::Instant;

use kv1::Redrawn;

use super::pace::{self, megabits};
use crate::offline::light::{Chip, Scene, is_held};
use crate::offline::lock;

/// How many scenes are drawn at once: a chip has several parts, one waits for the other.
pub(super) const AT_ONCE: usize = 2;
/// How many seconds a scene lasts before it is drawn, with those that follow or not.
const LASTS: f64 = 30.0;
/// How many parts it has at most. The film would come to an end otherwise where its line is
/// full of parts that wait for a scene, and the scene waits for more of them.
const MOST_PARTS: usize = 16;
/// What a small chip does, until this one is known: how many seconds of film it draws a
/// second, and the megabits of each.
const USUAL: [f64; 2] = [6.0, 2.0];
/// How many seconds of work the usual counts for.
const TELLS: f64 = 2.0;

/// Where the pictures of a scene come from. Nothing comes from a chip that failed, or that
/// gives way to someone who watches.
pub(super) type Answer = Receiver<Redrawn>;

pub(super) struct Scenes<'a> {
    chip: Chip<'a>,
    queue: Mutex<Receiver<Asked>>,
    state: Mutex<State>,
}

/// A scene to be drawn, how many seconds it lasts, and where it goes.
struct Asked {
    scene: Scene,
    seconds: f64,
    place: SyncSender<Redrawn>,
}

struct State {
    /// The scene more parts may come to.
    open: Option<Asked>,
    /// `None` once there is no more of the film.
    to_chip: Option<Sender<Asked>>,
    is_broken: bool,
    /// How many seconds of film wait to be drawn, or are being drawn.
    waiting: f64,
    drawn: Drawn,
}

/// What the chip drew so far.
#[derive(Default)]
struct Drawn {
    seconds: f64,
    megabits: f64,
    took: f64,
    /// How many scenes it draws, and since when it is that many.
    at_work: usize,
    since: Option<Instant>,
}

impl<'a> Scenes<'a> {
    pub(super) fn new(chip: Chip<'a>) -> Self {
        let (to_chip, queue) = channel();
        let state = State {
            open: None,
            to_chip: Some(to_chip),
            is_broken: false,
            waiting: 0.0,
            drawn: Drawn::default(),
        };
        Self {
            chip,
            queue: Mutex::new(queue),
            state: Mutex::new(state),
        }
    }

    /// What the chip does, or `None` where it does nothing any more.
    pub(super) fn pace(&self) -> Option<pace::Chip> {
        let state = lock(&self.state);
        let [speed, megabits] = state.drawn.each_second();
        (!state.is_broken).then_some(pace::Chip {
            speed,
            megabits,
            waiting: state.waiting,
        })
    }

    /// Has the next part of the film drawn, which begins and ends at `times` and lasts so
    /// many `seconds`. Answers where the scene comes from that begins with it, if one does.
    pub(super) fn draw(&self, times: (f64, Option<f64>), seconds: f64) -> Option<Answer> {
        let mut state = lock(&self.state);
        state.waiting += seconds;
        let (place, answer) = sync_channel(1);
        let is_new = state.open.is_none();
        let open = state.open.get_or_insert_with(|| Asked::from(times.0, place));
        open.scene.parts.push(times.0);
        open.scene.until = times.1;
        open.seconds += seconds;
        if open.seconds >= LASTS || open.scene.parts.len() >= MOST_PARTS {
            state.cut();
        }
        is_new.then_some(answer)
    }

    /// The next part is not drawn.
    pub(super) fn cut(&self) {
        lock(&self.state).cut();
    }

    /// There is no next part.
    pub(super) fn end(&self) {
        let mut state = lock(&self.state);
        state.cut();
        state.to_chip = None;
    }

    /// Draws one scene after another, until there is no more of the film.
    pub(super) fn work(&self) {
        while let Some(asked) = self.next() {
            if let Some(redrawn) = self.drawn(&asked) {
                let _ = asked.place.send(redrawn);
            }
        }
    }

    fn next(&self) -> Option<Asked> {
        lock(&self.queue).recv().ok()
    }

    fn drawn(&self, asked: &Asked) -> Option<Redrawn> {
        let is_broken = {
            let mut state = lock(&self.state);
            state.drawn.begins();
            state.is_broken
        };
        let drawn = (!is_broken).then(|| self.chip.draw(&asked.scene));
        let drawn = drawn.and_then(|drawn| drawn.inspect_err(told).ok());
        let weight = drawn.as_ref().map_or(0, Vec::len);
        let redrawn = drawn.and_then(Redrawn::read);
        let seconds = if redrawn.is_some() { asked.seconds } else { 0.0 };
        let mut state = lock(&self.state);
        state.waiting -= asked.seconds;
        state.is_broken |= redrawn.is_none() && !is_held();
        state.drawn.ends((seconds, megabits(weight)));
        redrawn
    }
}

fn told(error: &crate::ffmpeg_run::Broken) {
    tracing::info!(%error, "the video chip draws no more of this film");
}

impl Asked {
    fn from(from: f64, place: SyncSender<Redrawn>) -> Self {
        Self {
            scene: Scene {
                from,
                until: None,
                parts: Vec::new(),
            },
            seconds: 0.0,
            place,
        }
    }
}

impl State {
    fn cut(&mut self) {
        if let Some((asked, to_chip)) = self.open.take().zip(self.to_chip.as_ref()) {
            let _ = to_chip.send(asked);
        }
    }
}

impl Drawn {
    /// How many seconds of film are drawn a second, and how many megabits each has.
    fn each_second(&self) -> [f64; 2] {
        let [speed, megabits] = USUAL;
        let seconds = self.seconds + speed * TELLS;
        [
            seconds / (self.took + TELLS),
            (self.megabits + megabits * speed * TELLS) / seconds,
        ]
    }

    fn begins(&mut self) {
        self.at_work += 1;
        self.since.get_or_insert_with(Instant::now);
    }

    // A scene that came to nothing does not tell how fast the chip is.
    fn ends(&mut self, (seconds, megabits): (f64, f64)) {
        let since = self.since.take().map_or(0.0, |since| since.elapsed().as_secs_f64());
        self.at_work -= 1;
        self.since = (self.at_work > 0).then(Instant::now);
        self.took += since.min(seconds);
        self.seconds += seconds;
        self.megabits += megabits;
    }
}

#[cfg(test)]
mod tests;
