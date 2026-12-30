//! Several pieces of a film made light at once, as many as the [`Tempo`] finds. A
//! chip that waits for the processor between two pictures of one piece has time for
//! those of another. One more ffmpeg joins them as they come, beside the sound of
//! the film, on its clock.

use std::fs::{self, File};
use std::io;
use std::iter::{Enumerate, Zip};
use std::path::{Path, PathBuf};
use std::process::{ChildStdin, Command};
use std::slice::Iter;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::Duration;
use std::vec::IntoIter;

use super::dial::Dial;
use super::pieces::Piece;
use super::sound::Sound;
use super::tempo::{MOST, Tempo};
use super::{LONGEST, is_held, run, to_be_awaited};
use crate::ffmpeg_gate::Footprint;
use crate::ffmpeg_run::{Broken, Cancel, Terms, run_fed_between_rests};
use crate::hls::Light;
use crate::input;
use crate::offline::lock;

/// A film to be made light in `pieces`, which are kept in `folder` until they are
/// joined.
pub(in crate::offline) struct Work<'a> {
    pub film: &'a Path,
    pub light: &'a Light,
    pub pieces: &'a [Piece],
    pub folder: &'a Path,
    pub need: Footprint,
}

type Queue<'a> = Mutex<Zip<Enumerate<Iter<'a, Piece>>, IntoIter<Sender<()>>>>;
type Tools<'a> = (&'a Queue<'a>, &'a Tempo, &'a Dial);

impl Work<'_> {
    /// Makes the pieces and has `joiner` read them one after another beside the
    /// `sound` made for it, for as long as the film is not `gone`. Answers how long
    /// that worked.
    pub(in crate::offline) fn done_by(
        &self,
        (mut joiner, sound): (Command, Option<Sound>),
        gone: Cancel,
    ) -> Result<Duration, Broken> {
        let sound = sound.map(|sound| sound.handed_to(&mut joiner));
        let broken = OnceLock::new();
        let stop = || broken.get().is_some() || gone();
        let breaks = |error: Broken| drop(broken.set(error));
        let (told, ready): (Vec<_>, Vec<_>) = self.pieces.iter().map(|_| channel()).unzip();
        let queue = Mutex::new(self.pieces.iter().enumerate().zip(told));
        let (given, tempo) = (OnceLock::new(), Tempo::new());
        let dial = Dial::new(*self.light);
        let took = thread::scope(|threads| {
            for _ in 0..MOST {
                threads.spawn(|| self.make((&queue, &tempo, &dial), &stop, &breaks));
            }
            threads.spawn(|| sound.map(|sound| sound.make().map_err(breaks)));
            let joined = join(joiner, &stop, |to| drop(given.set(self.give(ready, to))));
            joined.and_then(|took| all(given.into_inner(), took)).map_err(breaks)
        });
        match broken.into_inner() {
            Some(error) => Err(error),
            None => Ok(took.unwrap_or_default()),
        }
    }

    // What is left of the queue is dropped once the work broke off, for nobody to
    // wait for a piece that does not come.
    fn make(&self, (queue, tempo, dial): Tools, stop: Cancel, breaks: &dyn Fn(Broken)) {
        loop {
            let place = tempo.place();
            let Some(((nth, piece), told)) = next(queue) else {
                return;
            };
            if stop() {
                continue;
            }
            match self.make_one((nth, *piece), dial, stop) {
                Ok(took) => {
                    let _ = told.send(());
                    piece.lasts().inspect(|film| place.made(*film, took));
                }
                Err(error) => breaks(error),
            }
        }
    }

    // The first piece is made alone, and finds out whether the chip has the part that
    // is asked for.
    fn make_one(
        &self,
        (nth, piece): (usize, Piece),
        dial: &Dial,
        stop: Cancel,
    ) -> Result<Duration, Broken> {
        let light = dial.light();
        let made = run(self.pass((nth, piece), &light), self.need, stop);
        if nth == 0 && dial.gives_up(&made) {
            return run(self.pass((nth, piece), self.light), self.need, stop);
        }
        if let (Some(film), Ok(file)) = (piece.lasts(), fs::metadata(self.file(nth))) {
            dial.made(&light, (film, file.len()));
        }
        made
    }

    fn pass(&self, (nth, piece): (usize, Piece), light: &Light) -> Command {
        let mut cmd = Command::new("ffmpeg");
        cmd.args(["-y", "-v", "error", "-nostdin"])
            .args(light.input_args())
            .args(piece.input_args())
            .args(input::file(self.film))
            .args(["-map", "0:v:0", "-fps_mode", "passthrough"])
            .args(light.output_args(piece.filter()))
            .args(["-movflags", "frag_keyframe+default_base_moof+delay_moov+frag_discont"])
            .args(["-f", "mp4"])
            .arg(self.file(nth));
        cmd
    }

    fn give(&self, ready: Vec<Receiver<()>>, mut to: ChildStdin) -> Result<(), Broken> {
        for (nth, ready) in ready.into_iter().enumerate() {
            ready.recv().map_err(|_| Broken::Cancelled)?;
            let piece = self.file(nth);
            io::copy(&mut File::open(&piece)?, &mut to)?;
            fs::remove_file(piece)?;
        }
        Ok(())
    }

    fn file(&self, nth: usize) -> PathBuf {
        self.folder.join(format!("{nth:05}.piece"))
    }
}

fn next<'a>(queue: &Queue<'a>) -> Option<((usize, &'a Piece), Sender<()>)> {
    lock(queue).next()
}

// A joiner that was not given every piece ends as if that were all of the film.
fn all(given: Option<Result<(), Broken>>, took: Duration) -> Result<Duration, Broken> {
    given.unwrap_or(Ok(()))?;
    Ok(took)
}

fn join(
    mut joiner: Command,
    stop: Cancel,
    give: impl FnOnce(ChildStdin) + Send,
) -> Result<Duration, Broken> {
    to_be_awaited(&mut joiner);
    let terms = Terms {
        within: LONGEST,
        need: Footprint::LIGHT,
        stop,
    };
    run_fed_between_rests(joiner, &terms, (&is_held, give))
}
