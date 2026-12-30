//! Pictures of a film drawn small in shades of gray, to look for something in them
//! without decoding the film.

use std::io::{self, Write};
use std::ops::Range;
use std::path::Path;
use std::process::{ChildStdin, Command};

use kv1::Stills;

use crate::ffmpeg_gate::{behind_playback, come_last};
use crate::ffmpeg_run::{run_through, Terms};
use crate::{indexes, input, page_cache};

/// How many pixels a picture is drawn in: across, and down.
pub type Size = (usize, usize);

/// A picture, a byte for each of its pixels.
pub struct Gray {
    pub pixels: Vec<u8>,
    /// How many of the seconds asked for it is the picture of.
    pub seconds: usize,
}

/// What stands in the film at `path` at each of `seconds`: the last picture there
/// that needs no other, which KV1 finds in the index of the film. Those pictures are
/// all that is read of it. A film KV1 does not read is an error, and so is one whose
/// pictures lean on others.
#[tracing::instrument(level = "trace", skip_all, name = "kv1::gray")]
pub fn drawn(
    path: &Path,
    seconds: Range<f64>,
    (size, terms): (Size, &Terms),
) -> Result<Vec<Gray>, String> {
    let film = indexes::open_made(path, &[], &|| !(terms.stop)()).map_err(|e| e.to_string())?;
    let within = 0..(seconds.end.min(film.seconds()) - seconds.start).ceil() as u32;
    if within.is_empty() {
        return Err("it is over by then".to_owned());
    }
    let mut stills = film.stills(within.map(|second| seconds.start + f64::from(second)));
    let lasting = stills.once_each();
    if !stills.are_a_film().map_err(|e| e.to_string())? {
        return Err("its pictures lean on others".to_owned());
    }
    let _released = page_cache::release_while_reading(path);
    // One ffmpeg has stopped reading says why itself, and leaves a picture out.
    let written = run_through(drawing(size), terms, |to| drop(give(&stills, to)));
    let pictures = written.map_err(|broken| broken.to_string())?.output;
    let pictures = pictures.chunks_exact(size.0 * size.1).map(<[u8]>::to_vec);
    if pictures.len() != lasting.len() {
        return Err(format!(
            "{} of its {} pictures were drawn",
            pictures.len(),
            lasting.len()
        ));
    }
    let drawn = |(pixels, seconds)| Gray { pixels, seconds };
    Ok(pictures.zip(lasting).map(drawn).collect())
}

fn drawing((across, down): Size) -> Command {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-v", "error", "-threads", "1"])
        .args(["-skip_loop_filter", "all"])
        .args(input::written_to_it("mp4"))
        .args(["-an", "-sn", "-dn", "-fps_mode", "passthrough"])
        .args(["-vf", &format!("scale={across}:{down},format=gray")])
        .args(["-f", "rawvideo", "-"]);
    behind_playback(&mut cmd);
    cmd
}

fn give(stills: &Stills, mut to: ChildStdin) -> io::Result<()> {
    come_last();
    to.write_all(&stills.init())?;
    for index in 0..stills.len() {
        to.write_all(&stills.still(index)?.unwrap_or_default())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
