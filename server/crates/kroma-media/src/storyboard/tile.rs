use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use tracing::info;

use crate::ffmpeg_gate::Footprint;
use crate::ffmpeg_run::{run_capturing, run_capturing_cancellable, Cancel};
use crate::{input, machine};

use super::{Plan, TILE_H, TILE_W};

const TILE_TIMEOUT: Duration = Duration::from_secs(120);
const MAX_WORKERS: usize = 8;
const HWACCEL_MARGIN: f64 = 0.9;

static MEASURED: OnceLock<Decode> = OnceLock::new();

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Decode {
    /// `-hwaccel auto`, where [`probe`] measured it faster.
    Hardware,
    /// Software, with the decoder told to hand back keyframes only.
    Keyframes,
}

impl Decode {
    pub(super) fn args(self) -> &'static [&'static str] {
        match self {
            // An input option, so it must precede `-i`. `nokey` and hwaccel are
            // incompatible on some devices, so the decoder emits every frame
            // and the pass takes the first.
            Decode::Hardware => &["-hwaccel", "auto"],
            Decode::Keyframes => &["-skip_frame", "nokey"],
        }
    }
}

/// Whether `-hwaccel auto` is worth it on this box, decided ONCE per process by
/// a real head-to-head over `input` and then kept. Hardware decode offloads the
/// CPU, but each tile is its own process, so the per-process device init can
/// make it a net loss for single-frame seeks on a fast CPU and a clear win on a
/// weak NAS with an iGPU. Each trial pass draws `need` from the budget.
pub fn probe(input: &str, dur_s: f64, need: Footprint) -> Decode {
    *MEASURED.get_or_init(|| measure(input, dur_s, need))
}

fn measure(input: &str, dur_s: f64, need: Footprint) -> Decode {
    // No GPU device node means `-hwaccel auto` can only fall back to software,
    // so the head-to-head (four more full keyframe decodes, ~10 s on a weak
    // NAS) would be pure startup waste. A GPU-less Synology box lands here.
    let may_have_a_gpu = cfg!(not(target_os = "linux")) || Path::new("/dev/dri").exists();
    let raced = may_have_a_gpu.then(|| race(input, dur_s, need)).flatten();
    raced.unwrap_or(Decode::Keyframes)
}

fn race(input: &str, dur_s: f64, need: Footprint) -> Option<Decode> {
    let at = (dur_s * 0.5) as u32;
    let scratch = tempfile::Builder::new().prefix("kroma-sb-probe-").tempdir().ok()?;
    let frame = scratch.path().join("frame.png");
    let by = |decode| {
        let grabber = Grabber {
            input,
            decode,
            need,
            cancel: &|| false,
        };
        let started = Instant::now();
        grabber.tile(at, &frame).ok()?;
        Some(started.elapsed())
    };
    // Warm the GOP into cache, and confirm software decode works at all.
    by(Decode::Keyframes)?;
    Some(quicker(by))
}

// Interleaved and best of two, so scheduling noise and any residual warming do
// not systematically favour one path.
fn quicker(mut timed: impl FnMut(Decode) -> Option<Duration>) -> Decode {
    use Decode::{Hardware, Keyframes};
    let runs = [Keyframes, Hardware, Keyframes, Hardware].map(|decode| (decode, timed(decode)));
    let best = |path| {
        let took = runs.iter().filter(|(decode, _)| *decode == path);
        took.filter_map(|(_, took)| *took).min()
    };
    let (software, hardware) = (best(Keyframes), best(Hardware));
    let faster = software
        .zip(hardware)
        .is_some_and(|(sw, hw)| hw < sw.mul_f64(HWACCEL_MARGIN));
    let (decode, path) = match faster {
        true => (Hardware, "hardware (-hwaccel auto)"),
        false => (Keyframes, "software"),
    };
    info!(hwaccel = faster, sw = ?software, hw = ?hardware, "storyboard decode path: {path}");
    decode
}

/// How the frames of one film are read for its tiles.
pub struct Grabber<'a> {
    pub input: &'a str,
    pub decode: Decode,
    /// What each pass draws from the budget.
    pub need: Footprint,
    pub cancel: Cancel<'a>,
}

impl Grabber<'_> {
    /// Grab every tile of `plan` with a fast keyframe seek, several in parallel
    /// as far as the budget admits passes, writing `px_<NNNN>.png` into
    /// `scratch`. One failed seek is tolerated (it becomes black padding through
    /// [`fill_gaps`]), and nothing landing at all is an error carrying the first
    /// cause captured. Blocking; run it on a blocking thread.
    pub fn grab(&self, plan: &Plan, scratch: &Path) -> Result<(), String> {
        let tile = |tile| self.tile(plan.at(tile), &scratch.join(name_of(tile)));
        match self.share_out(plan.count, tile) {
            (0, failed) => Err(failed.unwrap_or_else(|| "no tiles produced".to_string())),
            _ => Ok(()),
        }
    }

    /// Does `pass` for each number below `count`, several at once. How many landed
    /// comes back with the first failure.
    pub(super) fn share_out(
        &self,
        count: u32,
        pass: impl Fn(u32) -> Result<(), String> + Sync,
    ) -> (u32, Option<String>) {
        let (next, landed) = (AtomicU32::new(0), AtomicU32::new(0));
        let failed = OnceLock::new();
        let take = || Some(next.fetch_add(1, Ordering::Relaxed)).filter(|pass| *pass < count);
        let work = || {
            while let Some(number) = take().filter(|_| !(self.cancel)()) {
                match pass(number) {
                    Ok(()) => drop(landed.fetch_add(1, Ordering::Relaxed)),
                    Err(why) => drop(failed.set(why)),
                }
            }
        };
        std::thread::scope(|threads| {
            for _ in 0..workers().min(count as usize) {
                threads.spawn(work);
            }
        });
        (landed.into_inner(), failed.into_inner())
    }

    // `-ss` before `-i` is a fast input seek: ffmpeg jumps to the GOP at `at_s`
    // without decoding up to it.
    pub(super) fn tile(&self, at_s: u32, out: &Path) -> Result<(), String> {
        let mut cmd = Command::new("ffmpeg");
        cmd.args(["-v", "error", "-nostdin", "-threads", "1"]);
        cmd.args(self.decode.args());
        cmd.args(["-ss", &at_s.to_string()])
            .arg("-noaccurate_seek")
            .args(input::file(self.input))
            .args(["-an", "-sn", "-dn", "-frames:v", "1"])
            .args(drawn())
            .arg(out);
        run_capturing_cancellable(cmd, TILE_TIMEOUT, self.need, self.cancel)?;
        match out.exists() {
            true => Ok(()),
            false => Err("ffmpeg reported success but produced no frame".to_string()),
        }
    }
}

/// How a picture is made a tile and written.
pub(super) fn drawn() -> [String; 5] {
    let fill = format!(
        "scale={TILE_W}:{TILE_H}:force_original_aspect_ratio=increase,crop={TILE_W}:{TILE_H}"
    );
    // A ten bit source writes 16 bits a channel, and ffmpeg 8.1 laid a grid of
    // those out as a black sheet.
    ["-vf", &fill, "-pix_fmt", "rgb24", "-y"].map(str::to_owned)
}

/// Backfill every `px_<NNNN>.png` a seek did not produce with a black tile, so
/// the cells after it are not shifted.
pub fn fill_gaps(scratch: &Path, count: u32) {
    let missing: Vec<u32> = (0..count)
        .filter(|index| !scratch.join(name_of(*index)).exists())
        .collect();
    if missing.is_empty() {
        return;
    }
    let black = scratch.join("black.png");
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated(&format!(
            "color=c=black:s={TILE_W}x{TILE_H}"
        )))
        .args(["-frames:v", "1"])
        .arg(&black);
    let _ = run_capturing(cmd, TILE_TIMEOUT);
    for index in missing {
        let _ = std::fs::copy(&black, scratch.join(name_of(index)));
    }
}

pub(super) const TILE_PATTERN: &str = "px_%04d.png";

pub(super) fn name_of(index: u32) -> String {
    format!("px_{index:04}.png")
}

// One per core, clamped to a sane band: seeks are IO- and decode-bound, so a
// handful of workers hides the latency and past that extra processes only
// thrash shared storage.
fn workers() -> usize {
    machine::cores().clamp(2, MAX_WORKERS)
}

#[cfg(test)]
mod tests;
