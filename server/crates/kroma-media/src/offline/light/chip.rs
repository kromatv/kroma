//! Scenes of a film drawn on the video chip, for a download whose other parts are made
//! smaller without it.

use std::cell::Cell;
use std::path::Path;
use std::time::{Duration, Instant};

use super::dial::Dial;
use super::pieces::Piece;
use super::{LONGEST, is_held, to_be_awaited};
use crate::ffmpeg_gate::Footprint;
use crate::ffmpeg_run::{Broken, Cancel, Terms, run_read_between_rests};
use crate::hls::Light;

/// A little less than what a file rounds its times to.
const HALF_A_MILLISECOND: f64 = 0.0005;
/// How many seconds of film tell what the chip can do.
const A_FEW_PICTURES: f64 = 0.5;
/// How long a scene may take. It is drawn in a tenth of that by a small chip.
const PATIENCE: Duration = Duration::from_secs(90);
/// The scenes drawn are those that move the most, and stand beside finer ones.
const COARSEST: f64 = 31.0;

/// What a film shows between two pictures it can be begun with, in seconds on the clock
/// of its file.
#[derive(Clone, Debug, PartialEq)]
pub(in crate::offline) struct Scene {
    pub(in crate::offline) from: f64,
    /// `None` for the last one of the film.
    pub(in crate::offline) until: Option<f64>,
    /// When each of its parts begins.
    pub(in crate::offline) parts: Vec<f64>,
}

/// The chip, for as long as the film is not `gone`.
pub(in crate::offline) struct Chip<'a> {
    film: &'a Path,
    light: Light,
    need: Footprint,
    gone: Cancel<'a>,
    dial: Dial,
}

impl<'a> Chip<'a> {
    pub(in crate::offline) fn new(
        (film, light): (&'a Path, Light),
        need: Footprint,
        gone: Cancel<'a>,
    ) -> Self {
        Self {
            film,
            light,
            need,
            gone,
            dial: Dial::new(light).no_coarser_than(COARSEST),
        }
    }

    /// Draws the first pictures of the film, which begins at `from`, to find out what the
    /// chip can do.
    pub(in crate::offline) fn begin(&self, from: f64) -> Result<Vec<u8>, Broken> {
        let scene = Scene {
            from,
            until: Some(from + A_FEW_PICTURES),
            parts: vec![from],
        };
        let drawn = self.pass(&scene, &self.dial.light());
        if self.dial.gives_up(&drawn) {
            return self.pass(&scene, &self.light);
        }
        drawn
    }

    /// Draws `scene`: an MP4 in fragments, whose pictures come in the order they are
    /// shown in, one a player can begin with at the start of each part.
    pub(in crate::offline) fn draw(&self, scene: &Scene) -> Result<Vec<u8>, Broken> {
        let light = self.dial.light();
        let drawn = self.pass(scene, &light);
        if let (Some(until), Ok(drawn)) = (scene.until, &drawn) {
            self.dial.made(&light, (until - scene.from, drawn.len() as u64));
        }
        drawn
    }

    // The rest of the film waits for it: it is called off where it takes too long, which it
    // does not while it stands still for whoever watches.
    fn pass(&self, scene: &Scene, light: &Light) -> Result<Vec<u8>, Broken> {
        let keys: Vec<String> = scene.parts.iter().map(|part| before(*part)).collect();
        let mut cmd = Piece::between(scene.from, scene.until).drawn(self.film, light);
        cmd.args(["-bf", "0", "-force_key_frames", &keys.join(","), "-"]);
        to_be_awaited(&mut cmd);
        let since = Cell::new(Instant::now());
        let rest = || {
            let is_held = is_held();
            if is_held {
                since.set(Instant::now());
            }
            is_held
        };
        let terms = Terms {
            within: LONGEST,
            need: self.need,
            stop: &|| (self.gone)() || since.get().elapsed() > PATIENCE,
        };
        run_read_between_rests(cmd, &terms, &rest)
    }
}

fn before(time: f64) -> String {
    format!("{:.4}", (time - HALF_A_MILLISECOND).max(0.0))
}
