//! Puts the parts of a film into its file, in the order of the film.

use std::fs::File;
use std::io::{self, Write};
use std::path::Path;
use std::sync::Arc;
use std::sync::mpsc::Receiver;
use std::thread;
use std::time::Duration;

use kv1::{Aside, Ready, Redrawn, Seam, Whole};

use crate::ffmpeg_gate;
use crate::ffmpeg_run::{Broken, Cancel};
use crate::hls::progress;
use crate::offline::light::{Interest, is_held};
use crate::offline::shrunk::pace::megabits;
use crate::offline::shrunk::scenes::Answer;

const NAP: Duration = Duration::from_millis(250);
/// How many megabits the phone may be behind the file while someone watches.
const AHEAD: f64 = 512.0;

/// What came out of a film.
#[derive(Default)]
pub(in crate::offline::shrunk) struct Made {
    pub(in crate::offline::shrunk) bytes: u64,
    /// How many seconds of the film it holds, how many of them as they were, and how many
    /// the video chip drew.
    pub(in crate::offline::shrunk) seconds: f64,
    pub(in crate::offline::shrunk) left: f64,
    pub(in crate::offline::shrunk) drawn: f64,
    pub(in crate::offline::shrunk) took: Duration,
    /// Whether someone watched meanwhile.
    pub(in crate::offline::shrunk) gave_way: bool,
}

/// A part that was made, and how many seconds it lasts.
pub(super) struct Done {
    pub(super) bytes: Bytes,
    pub(super) seconds: f64,
}

/// What a part is written from.
pub(super) enum Bytes {
    Smaller(Vec<u8>),
    /// The same after one the chip draws, whose pictures decide how it begins.
    After(Ready),
    Left(Aside),
    /// One the chip draws. The first of a scene has where they all come from.
    Drawn(Aside, Option<Answer>),
}

/// Where a part comes from once it was made.
pub(super) type Place = io::Result<Receiver<Done>>;

/// The file, for as long as the film is not `gone`.
pub(super) struct Written<'a> {
    seam: Seam,
    scene: Option<Redrawn>,
    out: File,
    made: Made,
    interest: Option<&'a Interest>,
    gone: Cancel<'a>,
}

impl<'a> Written<'a> {
    pub(super) fn new(
        (whole, out): (&Arc<Whole>, File),
        interest: Option<&'a Interest>,
        gone: Cancel<'a>,
    ) -> Self {
        Self {
            seam: Seam::new(whole),
            scene: None,
            out,
            made: Made::default(),
            interest,
            gone,
        }
    }

    /// Writes the parts of `places` and then what `whole` ends with, and how far that got
    /// into the `folder` of the work.
    pub(super) fn all(
        mut self,
        places: Receiver<Place>,
        (whole, folder): (&Whole, &Path),
    ) -> Result<Made, Broken> {
        ffmpeg_gate::come_last();
        for place in places {
            let done = place?.recv();
            self.give_way();
            self.is_wanted()?;
            self.add(done.map_err(|_| Broken::Failed("a part was not made".to_owned()))?)?;
            progress::tell(folder, Duration::from_secs_f64(self.made.seconds));
        }
        self.is_wanted()?;
        self.put(&whole.end()?)?;
        Ok(self.made)
    }

    // The disk is for whoever watches: no part is written long before the phone takes it, and
    // they come one after the other where none takes them.
    fn give_way(&mut self) {
        while is_held() && !(self.gone)() {
            self.made.gave_way = true;
            let flow = self.interest.and_then(Interest::flow);
            if flow.is_some_and(|flow| megabits(self.made.bytes as usize) - flow.sent < AHEAD) {
                return;
            }
            thread::sleep(NAP);
            if flow.is_none() {
                return;
            }
        }
    }

    fn add(&mut self, done: Done) -> io::Result<()> {
        self.made.seconds += done.seconds;
        let bytes = match done.bytes {
            Bytes::Smaller(bytes) => self.seam.made(bytes),
            Bytes::After(ready) => self.seam.own(ready),
            Bytes::Left(aside) => {
                self.made.left += done.seconds;
                self.seam.own(aside.ready()?)
            }
            Bytes::Drawn(aside, answer) => {
                self.made.drawn += done.seconds;
                if let Some(answer) = answer {
                    self.scene = answer.recv().ok();
                }
                self.seam.redrawn(aside, self.scene.as_mut())?
            }
        };
        self.put(&bytes)
    }

    fn put(&mut self, bytes: &[u8]) -> io::Result<()> {
        self.made.bytes += bytes.len() as u64;
        self.out.write_all(bytes)
    }

    fn is_wanted(&self) -> Result<(), Broken> {
        if (self.gone)() { Err(Broken::Cancelled) } else { Ok(()) }
    }
}

#[cfg(test)]
mod tests;
