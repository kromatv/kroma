//! A title's picture made small: AV1, no taller than a phone needs, for a
//! download that takes a fraction of the room. It is far too slow to make while
//! someone waits, so the server makes it on its own time, a minute of film at a
//! time: the work can stop at any moment, a restart included, and loses that
//! minute at most.
//!
//! A server measures itself on the title it is asked for. It starts from the
//! middle, where a film is as hard to encode as it gets, and keeps the best
//! encode that takes at most four times the film's length.

mod join;
mod pace;
mod piece;
mod rung;

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use kroma_module_wire::VideoStream;

use super::shelf::{self, Place};
use super::Store;
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::Broken;
use pace::Pace;
use piece::Piece;
use rung::{Rung, LADDER};

const SLOWEST: u32 = 4;
const STUCK: Duration = Duration::from_secs(1800);
const SHORTEST: Duration = Duration::from_secs(120);
const SOUND_BYTES_PER_SECOND: u64 = 24_000;
const WORTH_MAKING_PERCENT: u64 = 70;
const RUNG: &str = "rung";

/// The title to make small.
#[derive(Clone, Debug)]
pub struct Source {
    pub input: PathBuf,
    pub duration: Duration,
    pub video: Option<VideoStream>,
}

impl Source {
    /// The most a second of a small copy may weigh and still be worth making.
    fn room(&self) -> Option<u64> {
        let whole = std::fs::metadata(&self.input).ok()?.len();
        let worth_making = whole.saturating_mul(WORTH_MAKING_PERCENT) / 100;
        Some(worth_making / self.duration.as_secs().max(1))
    }
}

/// What a smaller download would be.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Offer {
    /// About what it weighs.
    pub bytes: u64,
    /// About how long this server needs for it, left alone. `None` until it has
    /// measured itself on a title.
    pub takes: Option<Duration>,
}

/// Where a small picture stands.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Standing {
    Made,
    /// Not made yet: how much of it is, from 0 to 1, once any is.
    Unmade {
        progress: Option<f64>,
    },
    /// This server cannot make it.
    Refused,
}

impl Standing {
    /// How much of an unfinished one is made, from 0 to 1.
    pub fn share(&self) -> f64 {
        match self {
            Self::Unmade {
                progress: Some(share),
            } => *share,
            _ => 0.0,
        }
    }
}

/// How a run at a small picture ended.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Outcome {
    Made,
    /// Called off. What was made is kept, and the next run goes on from it.
    Stopped,
    /// This server is too slow for any encode worth keeping.
    TooSlow,
    Failed(String),
}

impl From<Broken> for Outcome {
    fn from(broken: Broken) -> Self {
        match broken {
            Broken::Cancelled => Self::Stopped,
            slow_or_failed => Self::Failed(slow_or_failed.to_string()),
        }
    }
}

impl From<std::io::Error> for Outcome {
    fn from(error: std::io::Error) -> Self {
        Broken::from(error).into()
    }
}

/// The small pictures kept beside the downloads made ahead, in the same budget.
#[derive(Clone)]
pub struct Small(pub(super) Arc<Store>);

impl Small {
    /// The small picture of the title at `input`, whether it is made or not.
    /// `None` where the title's file cannot be read.
    pub fn picture(&self, input: &Path) -> Option<PathBuf> {
        Some(Place::of(&self.0.root, input)?.picture)
    }

    /// What a smaller download of `source` with `audio_tracks` would be, or
    /// `None` where this server cannot make one or it would save too little to be
    /// worth the wait.
    pub fn offer(&self, source: &Source, audio_tracks: u64) -> Option<Offer> {
        let pace = Pace::read(&self.0.root, source.video.as_ref());
        let rung = match &pace {
            Some(pace) => pace.rung()?,
            None => LADDER[0],
        };
        let sound = audio_tracks * SOUND_BYTES_PER_SECOND;
        let weight = rung.bytes_per_second + sound;
        let worth_it = weight <= source.room()?;
        let offered = source.duration >= SHORTEST && worth_it && encodes(source);
        offered.then(|| Offer {
            bytes: source.duration.as_secs() * weight,
            takes: pace.and_then(|pace| pace.time_for(source.duration)),
        })
    }

    pub fn standing(&self, source: &Source) -> Standing {
        let root = &self.0.root;
        let Some(place) = Place::of(root, &source.input) else {
            return Standing::Refused;
        };
        if shelf::touch(&place.picture) {
            return Standing::Made;
        }
        if place.is_refused() || too_slow(root, source) {
            return Standing::Refused;
        }
        let made = piece::made(&place.pieces);
        let share = made as f64 / piece::count(source.duration) as f64;
        Standing::Unmade {
            progress: (made > 0).then(|| share.min(1.0)),
        }
    }

    /// Makes `source`'s picture small, going on from where the last run stopped,
    /// until it is whole or `stop` says so. `stop` is asked several times a
    /// second. `budget` caps the bytes kept with the downloads, 0 for no cap.
    pub fn make(&self, source: &Source, budget: u64, stop: &dyn Fn() -> bool) -> Outcome {
        let root = &self.0.root;
        let Some(place) = Place::of(root, &source.input) else {
            return Outcome::Failed("the title's file cannot be read".to_owned());
        };
        if place.picture.is_file() {
            return Outcome::Made;
        }
        if too_slow(root, source) {
            return Outcome::TooSlow;
        }
        shelf::touch(&place.pieces);
        let bytes = source.duration.as_secs() * LADDER[0].bytes_per_second;
        for path in self.0.doomed(bytes, budget) {
            shelf::remove(&path);
        }
        let making = Making {
            root,
            place: &place,
            source,
            starts_at: join::starts_at(&source.input).unwrap_or(0.0),
            stop,
        };
        let outcome = making.run().err().unwrap_or(Outcome::Made);
        if let Outcome::Failed(_) = outcome {
            place.refuse();
        }
        outcome
    }
}

struct Making<'a> {
    root: &'a Path,
    place: &'a Place,
    source: &'a Source,
    starts_at: f64,
    stop: &'a dyn Fn() -> bool,
}

impl Making<'_> {
    fn run(&self) -> Result<(), Outcome> {
        let work = &self.place.pieces;
        std::fs::create_dir_all(work)?;
        let rung = self.rung()?;
        let count = piece::count(self.source.duration);
        for piece in (0..count).map(|index| self.piece(index)) {
            self.make_piece(piece, rung)?;
        }
        let whole = join::join((work, count), self.starts_at, self.stop)?;
        std::fs::rename(whole, &self.place.picture)?;
        let _ = std::fs::remove_dir_all(work);
        Ok(())
    }

    fn make_piece(&self, piece: Piece, rung: Rung) -> Result<(), Outcome> {
        let work = &self.place.pieces;
        if piece.file(work).is_file() {
            return Ok(());
        }
        if !piece.has_pictures(&self.source.input) {
            piece.skip(work)?;
        } else {
            piece.encode((self.source, rung), (work, STUCK), self.stop)?;
        }
        Ok(())
    }

    fn piece(&self, index: u64) -> Piece {
        Piece::of(self.source, self.starts_at, index)
    }

    fn rung(&self) -> Result<Rung, Outcome> {
        let kept = self.place.pieces.join(RUNG);
        let named = std::fs::read_to_string(&kept).unwrap_or_default();
        if let Some(rung) = Rung::named(&named) {
            return Ok(rung);
        }
        let rung = self.measured()?;
        std::fs::write(&kept, rung.name)?;
        Ok(rung)
    }

    fn measured(&self) -> Result<Rung, Outcome> {
        let middle = piece::count(self.source.duration) / 2;
        let sample = [middle, 0]
            .map(|index| self.piece(index))
            .into_iter()
            .find(|piece| piece.has_pictures(&self.source.input))
            .ok_or_else(|| Outcome::Failed("no picture could be read from it".to_owned()))?;
        let film = sample.length(self.source);
        for rung in LADDER {
            let within = (self.place.pieces.as_path(), film * SLOWEST);
            match sample.encode((self.source, rung), within, self.stop) {
                Ok(took) => {
                    Pace::kept(rung, film, took).write(self.root, self.source.video.as_ref());
                    return Ok(rung);
                }
                Err(Broken::TimedOut(_)) => {}
                Err(broken) => return Err(broken.into()),
            }
        }
        Pace::too_slow().write(self.root, self.source.video.as_ref());
        Err(Outcome::TooSlow)
    }
}

fn too_slow(root: &Path, source: &Source) -> bool {
    Pace::read(root, source.video.as_ref()).is_some_and(|pace| pace.rung().is_none())
}

fn encodes(source: &Source) -> bool {
    static LISTED: OnceLock<bool> = OnceLock::new();
    let need = Footprint::encoding_av1(source.video.as_ref());
    *LISTED.get_or_init(lists_the_encoder) && ffmpeg_gate::could_hold(need)
}

fn lists_the_encoder() -> bool {
    Command::new("ffmpeg")
        .args(["-hide_banner", "-encoders"])
        .output()
        .is_ok_and(|listed| String::from_utf8_lossy(&listed.stdout).contains(" libsvtav1 "))
}

#[cfg(test)]
mod tests;
