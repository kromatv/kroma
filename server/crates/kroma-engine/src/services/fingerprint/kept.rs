//! The fingerprints of files that were listened to, written down so that a season
//! listens only to the episode it just got, and a film is listened to once.

use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use anyhow::Result;
use kroma_media::tmp_file::publish;
use kroma_primitives::{file_stamp, short_hash};

use super::{Window, WindowFp};

/// Where they are, in the server's data folder.
pub const FOLDER: &str = "fingerprints";

// Changes whenever the same sound gives another fingerprint.
const VERSION: u32 = 1;
const KEPT_FOR: Duration = Duration::from_hours(90 * 24);

/// What of a file a fingerprint is of.
#[derive(Debug, Clone, Copy)]
pub(crate) enum Part {
    Window(Window),
    Whole,
}

impl From<Window> for Part {
    fn from(window: Window) -> Self {
        Self::Window(window)
    }
}

/// The fingerprint of `part` of the file at `path`: the one that is in `dir`
/// for the file as it is, or else what `listen` gives.
pub(crate) fn heard(
    dir: &Path,
    (path, part): (&Path, impl Into<Part>),
    listen: impl FnOnce() -> Result<WindowFp>,
) -> Result<WindowFp> {
    let Some(place) = Place::of(dir, path, part.into()) else {
        return listen();
    };
    if let Some(known) = place.read() {
        return Ok(known);
    }
    let heard = listen()?;
    place.write(&heard);
    Ok(heard)
}

/// Removes those no season has asked for in three months, and tells how many.
pub fn forget_idle(dir: &Path, now: SystemTime) -> usize {
    let files = fs::read_dir(dir).into_iter().flatten().flatten();
    files
        .filter(|file| is_idle(&file.path(), now) && fs::remove_file(file.path()).is_ok())
        .count()
}

fn is_idle(file: &Path, now: SystemTime) -> bool {
    let asked_for = fs::metadata(file).and_then(|meta| meta.modified());
    asked_for.is_ok_and(|at| now.duration_since(at).is_ok_and(|age| age > KEPT_FOR))
}

struct Place {
    at: PathBuf,
    head: String,
}

impl Place {
    fn of(dir: &Path, path: &Path, part: Part) -> Option<Self> {
        let stamp = file_stamp(path)?;
        let (side, length) = match part {
            Part::Window(Window { secs, from_end, duration_s }) => {
                let side = if from_end { "end" } else { "start" };
                (side, format!("{secs}|{duration_s}"))
            }
            Part::Whole => ("whole", String::new()),
        };
        Some(Self {
            at: dir.join(format!("{}.{side}", short_hash(&path.to_string_lossy()))),
            head: format!("{VERSION}|{length}|{stamp}\n"),
        })
    }

    fn read(&self) -> Option<WindowFp> {
        let written = fs::read(&self.at).ok()?;
        let (start, rest) = written
            .strip_prefix(self.head.as_bytes())?
            .split_first_chunk()?;
        let (len, items) = rest.split_first_chunk()?;
        self.asked_for();
        Some(WindowFp {
            data: items
                .as_chunks()
                .0
                .iter()
                .copied()
                .map(u32::from_le_bytes)
                .collect(),
            window_start_s: f64::from_le_bytes(*start),
            len_s: f64::from_le_bytes(*len),
        })
    }

    fn asked_for(&self) {
        let _ = File::options()
            .append(true)
            .open(&self.at)
            .and_then(|file| file.set_modified(SystemTime::now()));
    }

    fn write(&self, heard: &WindowFp) {
        let mut written = self.head.clone().into_bytes();
        written.extend(heard.window_start_s.to_le_bytes());
        written.extend(heard.len_s.to_le_bytes());
        written.extend(heard.data.iter().flat_map(|item| item.to_le_bytes()));
        publish(&self.at, |tmp| fs::write(tmp, written).is_ok());
    }
}

#[cfg(test)]
mod tests;
