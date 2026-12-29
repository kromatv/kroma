//! A title's preview: a few uncut shots of it with their sound, light enough to
//! play the moment someone stops on the title. The picture is written once, and
//! the sound once for each language, so nobody downloads a language they do not
//! hear.
//!
//! The shots are picked from the scrub-bar sheet, which is on disk already, so
//! the film itself is read for a few seconds around each shot and nowhere else.

mod encode;
mod joined;
mod score;
mod shots;
mod sound;
mod steady;

use std::path::{Path, PathBuf};
use std::time::Duration;

use kroma_module_wire::VideoStream;

use crate::ffmpeg_run::Broken;
use crate::storyboard::Plan;

pub use encode::Format;
pub use joined::joined;
pub use sound::sounds;

const SHOTS: usize = 5;
const FEWEST_SHOTS: usize = 3;
const SHOT: Duration = Duration::from_secs(3);
const NOTHING_TO_SHOW_BELOW: Duration = Duration::from_secs(300);
const DOLBY_VISION_ALONE: u32 = 5;

/// The film a preview is made of.
#[derive(Clone, Debug)]
pub struct Film {
    pub input: PathBuf,
    pub duration: Duration,
    pub video: Option<VideoStream>,
}

impl Film {
    /// Whether a preview can be made of it. One of a few minutes has too little
    /// to pick from, and one whose only picture is Dolby Vision profile 5 has
    /// colours no plain decoder can read.
    pub fn can_be_previewed(&self) -> bool {
        let profile = self
            .video
            .as_ref()
            .and_then(|video| video.dolby_vision_profile);
        self.duration >= NOTHING_TO_SHOW_BELOW && profile != Some(DOLBY_VISION_ALONE)
    }
}

/// The film's scrub-bar sheet and the grid it is laid out on.
pub struct Sheet<'a> {
    pub image: &'a Path,
    pub plan: Plan,
}

/// The film a preview is being made of, where the work goes, and the question
/// that calls it off, asked several times a second.
pub struct Desk<'a> {
    pub film: &'a Film,
    pub scratch: &'a Path,
    pub stop: &'a dyn Fn() -> bool,
}

/// A preview to write: the second each of its shots starts at, and its format.
#[derive(Clone, Copy)]
pub struct Cut<'a> {
    pub starts: &'a [f64],
    pub format: Format,
}

/// The second each shot of the film's preview starts at, in the film's order.
#[tracing::instrument(level = "trace", skip_all, name = "preview::pick")]
pub fn pick(sheet: &Sheet, desk: &Desk) -> Result<Vec<f64>, Broken> {
    let candidates = shots::candidates(sheet, desk)?;
    let mut picked: Vec<f64> = Vec::new();
    for bucket in candidates {
        picked.extend(first_steady(&bucket, &picked, desk)?);
    }
    match picked.len() {
        few if few < FEWEST_SHOTS => Err(Broken::Failed(format!("only {few} shots worth showing"))),
        _ => Ok(picked),
    }
}

/// Writes the picture of the preview `cut` describes to `out`. A shot made before the work was
/// called off is found on the desk and kept, so starting again from the same desk
/// goes on where it stopped.
#[tracing::instrument(level = "trace", skip_all, name = "preview::encode")]
pub fn write(cut: Cut, desk: &Desk, out: &Path) -> Result<(), Broken> {
    let mut pieces = Vec::new();
    for (index, start) in cut.starts.iter().enumerate() {
        let piece = desk.scratch.join(format!("{}-{index}.mp4", cut.format.name));
        if !piece.exists() {
            cut.format.encode(desk, *start, &piece)?;
        }
        pieces.push(piece);
    }
    encode::join(&pieces, desk, out)
}

fn first_steady(bucket: &[f64], picked: &[f64], desk: &Desk) -> Result<Option<f64>, Broken> {
    let apart = SHOT.as_secs_f64() + 1.0;
    for at in bucket {
        let found = steady::near(*at, desk)?;
        let new = found.filter(|start| picked.iter().all(|other| (start - other).abs() > apart));
        if new.is_some() {
            return Ok(new);
        }
    }
    Ok(None)
}

#[cfg(test)]
mod tests;
