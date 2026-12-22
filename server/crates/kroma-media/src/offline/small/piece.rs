use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use super::rung::Rung;
use super::{Source, SOUND_BYTES_PER_SECOND};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_timed, Broken, Terms};
use crate::{input, page_cache};

pub(super) const LENGTH: Duration = Duration::from_secs(60);

const QUALITY: &str = "32";
const FRAMES_BETWEEN_KEYFRAMES: &str = "120";

/// A minute of the title, cut on the source's own clock. The first piece has no
/// start and the last no end, so nothing at either edge is lost.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Piece {
    pub index: u64,
    from: Option<f64>,
    to: Option<f64>,
}

pub(super) fn count(duration: Duration) -> u64 {
    (duration.as_secs() / LENGTH.as_secs()).max(1)
}

impl Piece {
    pub(super) fn of(source: &Source, starts_at: f64, index: u64) -> Self {
        let at = |index: u64| starts_at + (index * LENGTH.as_secs()) as f64;
        Self {
            index,
            from: (index > 0).then(|| at(index)),
            to: (index + 1 < count(source.duration)).then(|| at(index + 1)),
        }
    }

    pub(super) fn length(&self, source: &Source) -> Duration {
        if self.to.is_some() {
            return LENGTH;
        }
        source
            .duration
            .saturating_sub(LENGTH * u32::try_from(self.index).unwrap_or(u32::MAX))
    }

    pub(super) fn file(&self, work: &Path) -> PathBuf {
        file(work, self.index)
    }

    /// Whether the film shows anything during the piece. Its sound can run on
    /// for minutes after its picture, and an encoder given no frame at all may
    /// never end.
    pub(super) fn has_pictures(&self, input: &Path) -> bool {
        let from = self.from.unwrap_or(f64::MIN);
        let read = [self.from, self.to]
            .map(|at| at.map_or_else(String::new, |at| at.to_string()))
            .join("%");
        let shown = Command::new("ffprobe")
            .args(["-v", "error", "-select_streams", "v:0"])
            .args(["-read_intervals", &read])
            .args(["-show_entries", "packet=pts_time", "-of", "csv=p=0"])
            .args(input::file(input))
            .output();
        shown.is_ok_and(|shown| {
            String::from_utf8_lossy(&shown.stdout)
                .lines()
                .filter_map(|line| line.trim_end_matches(',').parse::<f64>().ok())
                .any(|at| at >= from)
        })
    }

    /// Leaves an empty file in place of a piece with nothing to show.
    pub(super) fn skip(&self, work: &Path) -> std::io::Result<()> {
        std::fs::write(self.file(work), [])
    }

    /// Encodes the piece into `work`, `within` its time, saying how long it took.
    pub(super) fn encode(
        &self,
        (source, rung): (&Source, Rung),
        (work, within): (&Path, Duration),
        stop: &dyn Fn() -> bool,
    ) -> Result<Duration, Broken> {
        let part = work.join("part");
        let mut cmd = Command::new("ffmpeg");
        cmd.arg("-y").args(self.args(source, rung)).arg(&part);
        ffmpeg_gate::behind_playback(&mut cmd);
        let _read = page_cache::release_while_reading(&source.input);
        let terms = Terms {
            within,
            need: Footprint::encoding_av1(source.video.as_ref()),
            stop,
        };
        let took = run_timed(cmd, &terms)?;
        std::fs::rename(part, self.file(work)).map_err(|e| Broken::Failed(e.to_string()))?;
        Ok(took)
    }

    pub(super) fn args(&self, source: &Source, rung: Rung) -> Vec<OsString> {
        let mut args = words(&["-v", "error", "-nostdin", "-copyts"]);
        if let Some(from) = self.from {
            args.extend(words(&["-noaccurate_seek", "-seek_timestamp", "1", "-ss"]));
            args.push(from.to_string().into());
        }
        args.extend(input::file(&source.input));
        args.extend(words(&["-map", "0:v:0", "-vf"]));
        args.push(format!("{},{}", self.trim(), rung.scale()).into());
        args.extend(words(&["-fps_mode", "passthrough"]));
        args.extend(words(&["-enc_time_base", "1/1000"]));
        args.extend(words(&["-pix_fmt", "yuv420p10le", "-c:v", "libsvtav1"]));
        args.extend(words(&["-preset", &rung.preset.to_string()]));
        args.extend(words(&["-crf", QUALITY, "-g", FRAMES_BETWEEN_KEYFRAMES]));
        args.extend(words(&["-maxrate", &heaviest_bits(source, rung).to_string()]));
        args.extend(words(&["-f", "matroska"]));
        args
    }

    fn trim(&self) -> String {
        let edges = [("start", self.from), ("end", self.to)]
            .into_iter()
            .filter_map(|(edge, at)| Some(format!("{edge}={}", at?)))
            .collect::<Vec<_>>();
        if edges.is_empty() {
            return "null".to_owned();
        }
        format!("trim={}", edges.join(":"))
    }
}

fn heaviest_bits(source: &Source, rung: Rung) -> u64 {
    let room = source.room().unwrap_or(u64::MAX);
    rung.heaviest(room.saturating_sub(SOUND_BYTES_PER_SECOND)) * 8
}

pub(super) fn file(work: &Path, index: u64) -> PathBuf {
    work.join(format!("{index:05}.mkv"))
}

pub(super) fn made(work: &Path) -> u64 {
    let Ok(entries) = std::fs::read_dir(work) else {
        return 0;
    };
    entries
        .filter_map(Result::ok)
        .filter(|entry| entry.path().extension().is_some_and(|ext| ext == "mkv"))
        .count() as u64
}

fn words(list: &[&str]) -> Vec<OsString> {
    list.iter().map(OsString::from).collect()
}
