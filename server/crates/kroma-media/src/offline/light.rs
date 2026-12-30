//! Downloads made light on the video chip while a phone takes them. One gives way
//! to whoever watches: its pass stands still, and no transfer of it begins,
//! until they are done. It is called off once the phone gave it up.

mod chip;
mod crew;
mod dial;
mod line;
mod pieces;
mod sound;
mod tempo;

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use super::small::{Offer, SHORTEST, SOUND_BYTES_PER_SECOND, Small, Source};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{Broken, Terms, run_between_rests};
use crate::hls::{Light, process};
use line::Line;

pub(super) use chip::{Chip, Scene};
pub(super) use crew::Work;
pub(super) use line::{Flow, Taker};
pub(super) use pieces::cut;
pub(super) use sound::Sound;

const LONGEST: Duration = Duration::from_secs(24 * 3600);

/// Who a download is made light for.
pub(super) struct Interest {
    film: PathBuf,
    given_up: AtomicBool,
    followers: Arc<()>,
    line: Line,
}

impl Interest {
    pub(super) fn in_film(film: PathBuf) -> Arc<Self> {
        Arc::new(Self {
            film,
            given_up: AtomicBool::new(false),
            followers: Arc::default(),
            line: Line::default(),
        })
    }

    pub(super) fn renew(&self) {
        self.given_up.store(false, Ordering::Relaxed);
    }

    /// Counts whoever holds the answer among those who take the file.
    pub(super) fn follow(self: &Arc<Self>) -> Taker {
        self.renew();
        Taker::of(self.clone(), self.followers.clone())
    }

    /// How the phone takes it meanwhile, once that is known.
    pub(super) fn flow(&self) -> Option<Flow> {
        self.line.flow()
    }

    pub(super) fn give_up(&self, film: &Path) {
        if self.film == film {
            self.given_up.store(true, Ordering::Relaxed);
        }
    }

    pub(super) fn is_gone(&self) -> bool {
        self.given_up.load(Ordering::Relaxed) && Arc::strong_count(&self.followers) == 1
    }
}

/// Whether light downloads stand still, for someone who watches.
pub(super) fn is_held() -> bool {
    ffmpeg_gate::is_reserved()
}

/// About what `film` made `light` weighs with `audio_tracks`.
pub(super) fn weight(light: &Light, film: Duration, audio_tracks: u64) -> u64 {
    let second = light.codec().bits_per_second() / 8 + audio_tracks * SOUND_BYTES_PER_SECOND;
    film.as_secs() * second
}

/// Runs the pass that makes a light download, for as long as it is not `gone`,
/// and answers how long it worked. It yields the disk and keeps its share of the
/// processor: it stands still while anybody watches, and a phone waits for it.
pub(super) fn run(
    mut cmd: Command,
    need: Footprint,
    gone: &dyn Fn() -> bool,
) -> Result<Duration, Broken> {
    to_be_awaited(&mut cmd);
    let terms = Terms {
        within: LONGEST,
        need,
        stop: gone,
    };
    run_between_rests(cmd, &terms, &is_held)
}

fn to_be_awaited(cmd: &mut Command) {
    process::tie(cmd);
    ffmpeg_gate::behind_the_disk(cmd);
}

/// Writes down that `film` took `took` to be made `light`, for the next one to say
/// how long it takes.
pub(super) fn note(root: &Path, light: &Light, (film, took): (Duration, Duration)) {
    let speed = film.as_secs_f64() / took.as_secs_f64().max(f64::EPSILON);
    let kind = light.kind();
    tracing::info!(%kind, speed, "a film was made light");
    let _ = std::fs::write(speed_file(root, light), speed.to_string());
}

fn time_for(root: &Path, light: &Light, film: Duration) -> Option<Duration> {
    let speed: f64 = std::fs::read_to_string(speed_file(root, light))
        .ok()?
        .parse()
        .ok()?;
    Duration::try_from_secs_f64(film.as_secs_f64() / speed).ok()
}

fn speed_file(root: &Path, light: &Light) -> PathBuf {
    root.join(format!("light-speed-{}", light.kind()))
}

impl Small {
    /// What `source` made `light` with `audio_tracks` would be, or None where it
    /// would save too little.
    pub fn offer_light(&self, source: &Source, light: &Light, audio_tracks: u64) -> Option<Offer> {
        let bytes = weight(light, source.duration, audio_tracks);
        let room = source.room()?.saturating_mul(source.duration.as_secs());
        (source.duration >= SHORTEST && bytes <= room).then(|| Offer {
            bytes,
            takes: time_for(&self.0.root, light, source.duration),
        })
    }
}
