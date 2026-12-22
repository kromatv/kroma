use std::path::{Path, PathBuf};
use std::time::Duration;

use kroma_module_wire::VideoStream;
use serde::{Deserialize, Serialize};

use super::rung::Rung;

const TRUSTED_FOR: Duration = Duration::from_secs(7 * 24 * 3600);
const FULL_HD_PIXELS: u64 = 1920 * 1088;

/// How fast this server encoded the last title it measured itself on. Titles
/// above full HD are measured apart: reading them takes far longer.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Pace {
    /// The rung it kept, or none where every one was too slow.
    rung: Option<String>,
    /// Seconds of film encoded in a second.
    speed: f64,
}

impl Pace {
    pub(super) fn kept(rung: Rung, film: Duration, took: Duration) -> Self {
        Self {
            rung: Some(rung.name.to_owned()),
            speed: film.as_secs_f64() / took.as_secs_f64().max(f64::EPSILON),
        }
    }

    pub(super) fn too_slow() -> Self {
        Self {
            rung: None,
            speed: 0.0,
        }
    }

    pub(super) fn rung(&self) -> Option<Rung> {
        Rung::named(self.rung.as_deref()?)
    }

    pub(super) fn time_for(&self, film: Duration) -> Option<Duration> {
        self.rung()?;
        Duration::try_from_secs_f64(film.as_secs_f64() / self.speed).ok()
    }

    /// What was measured under `root` on titles like `video`, while it is recent
    /// enough to go by.
    pub(super) fn read(root: &Path, video: Option<&VideoStream>) -> Option<Self> {
        let path = file(root, video);
        let age = std::fs::metadata(&path)
            .ok()?
            .modified()
            .ok()?
            .elapsed()
            .unwrap_or_default();
        if age > TRUSTED_FOR {
            return None;
        }
        serde_json::from_slice(&std::fs::read(path).ok()?).ok()
    }

    pub(super) fn write(&self, root: &Path, video: Option<&VideoStream>) {
        if let Ok(json) = serde_json::to_vec(self) {
            let _ = std::fs::write(file(root, video), json);
        }
    }
}

fn file(root: &Path, video: Option<&VideoStream>) -> PathBuf {
    let pixels = video.and_then(|video| Some(u64::from(video.width?) * u64::from(video.height?)));
    let name = match pixels {
        Some(pixels) if pixels > FULL_HD_PIXELS => "pace-above-full-hd.json",
        _ => "pace.json",
    };
    root.join(name)
}
