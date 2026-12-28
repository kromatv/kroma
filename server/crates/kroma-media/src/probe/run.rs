//! Invoke the `ffprobe` CLI on one file: availability check, the per-file run,
//! and what a refusal means against an extension guess.

use std::path::Path;
use std::process::{Command, Output};
use std::sync::{Arc, OnceLock};

use tracing::debug;

use kroma_module_wire::VideoStream;

use crate::input;

use super::parse::build_result;
use super::ProbeResult;

const REASON_CHARS: usize = 200;

/// Whether this machine's ffprobe answers, asked once, by the first who needs to
/// know. Every clone shares the answer.
#[derive(Clone, Default)]
pub struct Ffprobe(Arc<OnceLock<bool>>);

impl Ffprobe {
    /// One that is not there, with nothing asked.
    pub fn absent() -> Self {
        Self(Arc::new(OnceLock::from(false)))
    }

    /// Blocking the first time, while ffprobe answers.
    pub fn is_available(&self) -> bool {
        *self.0.get_or_init(|| {
            let asked = Command::new("ffprobe").arg("-version").output();
            asked.is_ok_and(|said| said.status.success())
        })
    }

    /// Whether it was asked and did not answer. Never waits: one that nobody
    /// has heard from yet is not missing.
    pub fn is_missing(&self) -> bool {
        self.0.get() == Some(&false)
    }
}

pub(super) const DURATION_ARGS: [&str; 6] = [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=nw=1:nk=1",
];

/// Reads just the container's `format.duration`: a header read, no frame decode,
/// so it is cheap enough to call on demand. `None` when ffprobe is missing or the
/// file has no readable duration.
#[tracing::instrument(level = "trace", skip_all, name = "ffprobe::duration")]
pub fn probe_duration_ms(path: &Path) -> Option<u64> {
    let out = Command::new("ffprobe")
        .args(DURATION_ARGS)
        .args(input::file(path))
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    super::duration_of(&out.stdout)
}

/// Best effort in one direction only: a missing ffprobe or output KROMA cannot
/// parse falls back to a container-extension guess, because neither is the
/// file's fault. A file ffprobe opened and refused comes back carrying its
/// reason and no invented streams.
///
/// `None` where ffprobe was killed before it answered: nothing was learned about
/// the file, so the caller must leave it to a later pass rather than record a
/// verdict that would stand for good.
#[tracing::instrument(level = "trace", skip_all, name = "ffprobe::probe_file")]
pub fn probe_file(path: &Path, ffprobe_present: bool) -> Option<ProbeResult> {
    if !ffprobe_present {
        return Some(fallback_from_extension(path));
    }
    described(path, run_ffprobe(path))
}

fn described(path: &Path, ran: std::io::Result<Output>) -> Option<ProbeResult> {
    let outcome = |out: Output| outcome_of(path, out.status.code(), &out.stdout, &out.stderr);
    match ran.map(outcome) {
        Ok(Outcome::Read(result)) => Some(*result),
        Ok(Outcome::Unreadable(reason)) => Some(ProbeResult {
            unreadable: Some(reason),
            ..ProbeResult::default()
        }),
        Ok(Outcome::Killed) => None,
        Ok(Outcome::NotProbed) => Some(fallback_from_extension(path)),
        Err(error) => {
            debug!(file = %path.display(), %error, "ffprobe failed to spawn; using extension guess");
            Some(fallback_from_extension(path))
        }
    }
}

enum Outcome {
    Read(Box<ProbeResult>),
    Unreadable(String),
    NotProbed,
    Killed,
}

// Failures log at DEBUG, not WARN: every worker probing every file would flood
// the default log, and a wholesale degradation still shows up as `probed` ≪
// `total` in the phase-2 summary.
fn run_ffprobe(path: &Path) -> std::io::Result<Output> {
    Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-show_format",
            "-show_streams",
            "-show_chapters",
            "-of",
            "json",
        ])
        .args(input::file(path))
        .output()
}

fn outcome_of(path: &Path, exit_code: Option<i32>, stdout: &[u8], stderr: &[u8]) -> Outcome {
    let Some(code) = exit_code else {
        debug!(file = %path.display(), "ffprobe was killed before it answered");
        return Outcome::Killed;
    };
    if code != 0 {
        let reason = failure_reason(path, stderr, code);
        debug!(file = %path.display(), code, %reason, "ffprobe refused the file");
        return Outcome::Unreadable(reason);
    }
    match serde_json::from_slice(stdout) {
        Ok(parsed) => Outcome::Read(Box::new(build_result(parsed))),
        Err(e) => {
            debug!(file = %path.display(), error = %e, "failed to parse ffprobe JSON; using extension guess");
            Outcome::NotProbed
        }
    }
}

fn failure_reason(path: &Path, stderr: &[u8], exit_code: i32) -> String {
    let text = String::from_utf8_lossy(stderr);
    // The reason reaches clients, which are never told a file's absolute path.
    let prefix = format!("{}: ", path.display());
    let said = text
        .lines()
        .rev()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(|line| line.trim_prefix(prefix.as_str()))
        .unwrap_or_default();
    if said.is_empty() {
        return format!("ffprobe exited with status {exit_code}");
    }
    said.chars().take(REASON_CHARS).collect()
}

fn fallback_from_extension(path: &Path) -> ProbeResult {
    let ext = path
        .extension()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or("")
        .to_ascii_lowercase();

    let codec = match ext.as_str() {
        "webm" => "vp9",
        "avi" => "mpeg4",
        "mp4" | "m4v" | "mov" | "mkv" | "ts" => "h264",
        _ => "unknown",
    };

    ProbeResult {
        video: Some(VideoStream {
            codec: codec.to_string(),
            ..VideoStream::default()
        }),
        ..ProbeResult::default()
    }
}

#[cfg(test)]
mod tests;
