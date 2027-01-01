use std::io::{self, Write};
use std::ops::Range;
use std::path::Path;
use std::process::{ChildStdin, Command};
use std::time::Duration;

use kv1::Stills;

use crate::ffmpeg_run::{Terms, run_fed};
use crate::{indexes, input};

use super::Grabber;

const TIMEOUT: Duration = Duration::from_secs(600);

impl Grabber<'_> {
    /// The picture at each of `seconds`, as [`Self::grab`] writes them, from those KV1
    /// finds in the index of the film, made first where its file has none. ffmpeg
    /// opens none of it: it is given those pictures alone, all of them in one pass, or
    /// each in its own where they lean on others. A film KV1 does not read, or one that
    /// misses a picture, is an error.
    pub fn grab_found(&self, seconds: &[u32], scratch: &Path) -> Result<(), String> {
        let film = indexes::open_made(self.input.as_ref(), &[], &|| !(self.cancel)());
        let film = film.map_err(|e| e.to_string())?;
        let stills = film.stills(seconds.iter().copied().map(f64::from));
        let together = stills.are_a_film().map_err(|e| e.to_string())?;
        let count = seconds.len() as u32;
        let (passes, each) = if together { (1, count) } else { (count, 1) };
        let pass = |pass: u32| self.draw(&stills, pass * each..(pass + 1) * each, scratch);
        match self.share_out(passes, pass) {
            (landed, _) if landed == passes => Ok(()),
            (_, failed) => Err(failed.unwrap_or_else(|| "cancelled".to_string())),
        }
    }

    fn draw(&self, stills: &Stills, tiles: Range<u32>, scratch: &Path) -> Result<(), String> {
        let mut cmd = Command::new("ffmpeg");
        cmd.args(["-v", "error", "-threads", "1"])
            .args(self.decode.args())
            .args(input::written_to_it("mp4"))
            .args(["-an", "-sn", "-dn"])
            .args(["-fps_mode", "passthrough"])
            .args(self.drawing.args())
            .args(["-start_number", &tiles.start.to_string()])
            .arg(scratch.join(self.drawing.pattern()));
        let terms = Terms {
            within: TIMEOUT,
            need: self.need,
            stop: self.cancel,
        };
        // One ffmpeg has stopped reading says why itself, and leaves a tile out.
        let feed = |to| drop(give(stills, tiles.clone(), to));
        run_fed(cmd, &terms, feed).map_err(|broken| broken.to_string())?;
        let missing = |tile: &u32| !scratch.join(self.drawing.name_of(*tile)).exists();
        match tiles.clone().find(missing) {
            Some(tile) => Err(format!("tile {tile} was not drawn")),
            None => Ok(()),
        }
    }
}

fn give(stills: &Stills, tiles: Range<u32>, mut to: ChildStdin) -> io::Result<()> {
    to.write_all(&stills.init())?;
    for tile in tiles {
        to.write_all(&stills.still(tile as usize)?.unwrap_or_default())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
