//! Where the credits roll in a picture: a dark frame carrying small text, a
//! roll a film runs to the end of the file and an episode may follow with a
//! scene. `ffmpeg` decodes the keyframes of the final stretch as tiny grayscale
//! frames at one per second; the pure half scores each frame and finds the run.

use std::ffi::OsString;
use std::ops::Range;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result, bail};
use kroma_media::ffmpeg_gate::behind_playback;
use kroma_media::ffmpeg_run::{run_read, Terms};
use kroma_media::{VideoEngine, gray, input, page_cache};
use tracing::debug;

use super::film_tail::FilmTail;

pub const WIDTH: usize = 160;
pub const HEIGHT: usize = 90;
const FRAME_BYTES: usize = WIDTH * HEIGHT;

const DARK_LUMA: u8 = 40;
const EDGE_STEP: i16 = 60;
const FILM_TEXT: TextRule = TextRule {
    min_dark: 0.6,
    min_edges: 0.02,
};
const EPISODE_TEXT: TextRule = TextRule {
    min_dark: 0.85,
    min_edges: 0.005,
};
const MAX_EDGES: f32 = 0.35;
const BLACK_DARK: f32 = 0.985;
const BLACK_EDGES: f32 = 0.002;

/// Seconds of text the tail must carry before it is called the credits.
pub const MIN_TEXT_S: usize = 60;
const MIN_COVERAGE: f32 = 0.6;
const GAP_S: usize = 4;
const SNAP_BACK_S: usize = 20;

const WINDOW_FRACTION: f64 = 0.2;
const MIN_WINDOW_S: f64 = 300.0;
const MAX_WINDOW_S: f64 = 1500.0;
const PACE_BYTES_PER_S: f64 = 8.0 * 1024.0 * 1024.0;
const MAX_READRATE: f64 = 16.0;

/// What one frame looks like: the share of pixels that are dark, and the share
/// of horizontal neighbours that differ sharply (small text is nothing but).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FrameStats {
    pub dark: f32,
    pub edges: f32,
}

#[derive(Debug, Clone, Copy)]
struct TextRule {
    min_dark: f32,
    min_edges: f32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Look {
    Text,
    Black,
    Scene,
}

impl FrameStats {
    fn look(self, text: TextRule) -> Look {
        if self.dark >= BLACK_DARK && self.edges <= BLACK_EDGES {
            Look::Black
        } else if self.dark >= text.min_dark && (text.min_edges..=MAX_EDGES).contains(&self.edges) {
            Look::Text
        } else {
            Look::Scene
        }
    }
}

fn read_looks(frames: &[FrameStats], text: TextRule) -> Vec<Look> {
    frames.iter().map(|f| f.look(text)).collect()
}

/// Score one `WIDTH` x `HEIGHT` grayscale frame.
pub fn frame_stats(gray: &[u8]) -> FrameStats {
    let total = gray.len().max(1) as f32;
    let dark = gray.iter().filter(|&&p| p < DARK_LUMA).count() as f32 / total;
    let mut steps = 0usize;
    let mut pairs = 0usize;
    let (rows, _) = gray.as_chunks::<WIDTH>();
    for row in rows {
        for w in row.windows(2) {
            pairs += 1;
            if (i16::from(w[0]) - i16::from(w[1])).abs() >= EDGE_STEP {
                steps += 1;
            }
        }
    }
    FrameStats {
        dark,
        edges: steps as f32 / pairs.max(1) as f32,
    }
}

/// The frame index (one per second) at which the credits begin: the earliest
/// text-on-dark frame that opens a run carrying at least [`MIN_TEXT_S`] of text,
/// after which most of the tail stays dark, snapped back onto the fade to black
/// that precedes it. `None` when the tail never looks like credits.
pub fn credits_start(frames: &[FrameStats]) -> Option<usize> {
    let looks = read_looks(frames, FILM_TEXT);
    let n = looks.len();
    let mut inside_after = vec![0usize; n + 1];
    for i in (0..n).rev() {
        inside_after[i] = inside_after[i + 1] + usize::from(looks[i] != Look::Scene);
    }
    let start = (0..n).find(|&i| {
        if looks[i] != Look::Text {
            return false;
        }
        let coverage = inside_after[i] as f32 / (n - i) as f32;
        coverage >= MIN_COVERAGE && run_from(&looks, i).0 >= MIN_TEXT_S
    })?;
    Some(snap_to_fade(&looks, start))
}

/// The last stretch of an episode's `frames` (one per second) that rolls like
/// credits: nearly black frames carrying even sparse text, and black frames,
/// with no gap longer than a few seconds, carrying at least `min_text_s`
/// seconds of text. Its start is snapped back onto the fade to black before
/// it, its end is one past its last frame, so a scene after the credits is
/// left out.
pub fn last_credits_run(frames: &[FrameStats], min_text_s: usize) -> Option<(usize, usize)> {
    let looks = read_looks(frames, EPISODE_TEXT);
    let mut found = None;
    let mut i = 0;
    while i < looks.len() {
        if looks[i] != Look::Text {
            i += 1;
            continue;
        }
        let (text, end) = run_from(&looks, i);
        if text >= min_text_s {
            found = Some((snap_to_fade(&looks, i), end));
        }
        i = end;
    }
    found
}

fn run_from(looks: &[Look], from: usize) -> (usize, usize) {
    let mut text = 0usize;
    let mut gap = 0usize;
    let mut end = from;
    for (i, &look) in looks.iter().enumerate().skip(from) {
        if look == Look::Scene {
            gap += 1;
            if gap > GAP_S {
                break;
            }
        } else {
            gap = 0;
            end = i + 1;
            text += usize::from(look == Look::Text);
        }
    }
    (text, end)
}

fn snap_to_fade(looks: &[Look], start: usize) -> usize {
    let floor = start.saturating_sub(SNAP_BACK_S);
    let mut at = start;
    while at > floor && looks[at - 1] == Look::Black {
        at -= 1;
    }
    at
}

fn tail_length_s(duration_s: f64) -> f64 {
    (duration_s * WINDOW_FRACTION)
        .clamp(MIN_WINDOW_S, MAX_WINDOW_S)
        .min(duration_s)
}

/// Read the final stretch of the film at `path`, `duration_ms` long, as
/// [`scan_tail`] does, paced so a heavy file leaves its disk to the viewers.
pub fn scan_film_tail(
    path: &Path,
    duration_ms: u64,
    (engine, terms): (VideoEngine, &Terms),
) -> Result<FilmTail> {
    let duration_s = duration_ms as f64 / 1000.0;
    let window = duration_s - tail_length_s(duration_s)..duration_s;
    let start_ms = (window.start * 1000.0) as u64;
    let frames = scan(path, window, (engine, pace(path, duration_s), terms))?;
    Ok(FilmTail {
        start_ms,
        end_ms: duration_ms,
        frames,
    })
}

/// Score one frame a second of `path` in `window`, in seconds, which goes to
/// its end, by the keyframes there alone: those KV1 finds in the index of the
/// film, read out of it by themselves, or, where that is not the `engine` or it
/// does not read the film, those ffmpeg meets as it goes through the window.
pub fn scan_tail(
    path: &Path,
    window: Range<f64>,
    (engine, terms): (VideoEngine, &Terms),
) -> Result<Vec<FrameStats>> {
    scan(path, window, (engine, Vec::new(), terms))
}

fn scan(
    path: &Path,
    window: Range<f64>,
    (engine, mut args, terms): (VideoEngine, Vec<OsString>, &Terms),
) -> Result<Vec<FrameStats>> {
    if engine == VideoEngine::Kv1 {
        match gray::drawn(path, window.clone(), ((WIDTH, HEIGHT), terms)) {
            Ok(pictures) => return Ok(one_a_second(&pictures)),
            Err(why) => debug!(input = %path.display(), why, "its end is left to ffmpeg"),
        }
    }
    args.extend(decode_args(path, window.start));
    run_scan(args, terms, path)
}

fn one_a_second(pictures: &[gray::Gray]) -> Vec<FrameStats> {
    pictures
        .iter()
        .flat_map(|picture| std::iter::repeat_n(frame_stats(&picture.pixels), picture.seconds))
        .collect()
}

fn run_scan(args: Vec<OsString>, terms: &Terms, path: &Path) -> Result<Vec<FrameStats>> {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(args);
    behind_playback(&mut cmd);
    let _released = page_cache::release_while_reading(path);
    let written = run_read(cmd, terms).context("credits scan")?;
    let frames: Vec<FrameStats> = written
        .output
        .as_chunks::<FRAME_BYTES>()
        .0
        .iter()
        .map(|frame| frame_stats(frame))
        .collect();
    if frames.is_empty() {
        bail!("no video decoded from {}", path.display());
    }
    Ok(frames)
}

fn pace(path: &Path, duration_s: f64) -> Vec<OsString> {
    let bytes_per_s = std::fs::metadata(path).map_or(0.0, |m| m.len() as f64 / duration_s.max(1.0));
    let paced = |rate| vec!["-readrate".into(), format!("{rate:.2}").into()];
    readrate(bytes_per_s).map(paced).unwrap_or_default()
}

fn readrate(bytes_per_s: f64) -> Option<f64> {
    let rate = PACE_BYTES_PER_S / bytes_per_s;
    (rate < MAX_READRATE).then_some(rate.max(1.0))
}

fn decode_args(path: &Path, window_start_s: f64) -> Vec<OsString> {
    let mut args: Vec<OsString> = Vec::new();
    args.extend(
        [
            "-v",
            "error",
            "-nostdin",
            "-threads",
            "1",
            "-skip_frame",
            "nokey",
        ]
        .map(OsString::from),
    );
    args.push(OsString::from("-ss"));
    args.push(OsString::from(format!("{window_start_s:.3}")));
    args.extend(input::file(path));
    args.extend(["-an", "-sn", "-vf"].map(OsString::from));
    args.push(OsString::from(format!(
        "fps=1,scale={WIDTH}:{HEIGHT},format=gray"
    )));
    args.extend(["-f", "rawvideo", "-"].map(OsString::from));
    args
}

#[cfg(test)]
mod tests;
