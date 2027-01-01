//! A title's preview: a few scenes of it with their sound, light enough to play
//! the moment someone stops on the title. The picture is written once, and the
//! sound once for each language, so nobody downloads a language they do not hear.
//!
//! The scenes are looked for around the best pictures of the scrub-bar sheet,
//! which is on disk already, so the film itself is read there and nowhere else.

mod cuts;
mod encode;
mod joined;
mod live;
mod moments;
mod scene;
mod score;
mod sound;
mod window;

use std::path::{Path, PathBuf};
use std::time::Duration;

use kroma_module_wire::VideoStream;

use crate::ffmpeg_run::Broken;
use crate::storyboard::Plan;

use scene::{apart, Found};

pub(crate) use encode::TO_SDR;
pub use encode::Format;
pub use joined::joined;
pub use live::{Heard, Live};
pub use sound::sounds;

/// Changes with what a preview is, so that the ones made before are made again.
pub const EDITION: u32 = 3;

const SCENES: usize = 4;
const FEWEST_SCENES: usize = 2;
const NOTHING_TO_SHOW_BELOW: Duration = Duration::from_secs(300);
const DOLBY_VISION_ALONE: u32 = 5;

/// The film a preview is made of.
#[derive(Clone, Debug)]
pub struct Film {
    pub input: PathBuf,
    pub duration: Duration,
    pub video: Option<VideoStream>,
    /// Its default track of sound, by its number among those alone. A scene opens and
    /// ends where nobody speaks in it.
    pub sound: Option<u32>,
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

/// A passage of the film, both in seconds.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Scene {
    pub start: f64,
    pub lasts: f64,
}

/// A preview to write: its scenes in the order they play, and its format.
#[derive(Clone, Copy)]
pub struct Cut<'a> {
    pub scenes: &'a [Scene],
    pub format: Format,
}

/// The scenes of the film's preview, in the film's order: about 45 seconds of it.
#[tracing::instrument(level = "trace", skip_all, name = "preview::pick")]
pub fn pick(sheet: &Sheet, desk: &Desk) -> Result<Vec<Scene>, Broken> {
    let mut picked: Vec<Scene> = Vec::new();
    for moments in moments::best(sheet, desk)? {
        picked.extend(scene_among(&moments, &picked, desk)?);
    }
    match picked.len() {
        few if few < FEWEST_SCENES => {
            Err(Broken::Failed(format!("only {few} scenes worth showing")))
        }
        _ => Ok(picked),
    }
}

/// The best second of each part of the film to show, in the film's order. This is all
/// that is known of its scenes before the film itself is read.
pub fn moments(sheet: &Sheet, desk: &Desk) -> Result<Vec<f64>, Broken> {
    let offered = moments::best(sheet, desk)?;
    Ok(offered.iter().filter_map(|part| part.first().copied()).collect())
}

/// Writes the picture of the preview `cut` describes to `out`. A scene made before
/// the work was called off is found on the desk and kept, so starting again from the
/// same desk goes on where it stopped.
#[tracing::instrument(level = "trace", skip_all, name = "preview::encode")]
pub fn write(cut: Cut, desk: &Desk, out: &Path) -> Result<(), Broken> {
    let mut pieces = Vec::new();
    for (index, scene) in cut.scenes.iter().enumerate() {
        let piece = desk.scratch.join(format!("{}-{index}.mp4", cut.format.name));
        if !piece.exists() {
            cut.format.encode(desk, *scene, &piece)?;
        }
        pieces.push((piece, scene.lasts));
    }
    encode::join(&pieces, desk, out)
}

fn scene_among(
    moments: &[f64],
    picked: &[Scene],
    desk: &Desk,
) -> Result<Option<Scene>, Broken> {
    let mut best: Option<Found> = None;
    for at in moments {
        let new = |found: &Found| picked.iter().all(|other| apart(found.scene, *other));
        best = scene::near(*at, desk)?
            .filter(new)
            .map(|found| found.or_better(best))
            .or(best);
        if best.is_some_and(Found::is_well_lit) {
            break;
        }
    }
    Ok(best.map(|found| found.scene))
}

#[cfg(test)]
mod tests;
