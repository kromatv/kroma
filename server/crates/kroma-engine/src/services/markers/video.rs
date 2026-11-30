//! Where the credits roll in a picture: a dark frame carrying small text, a
//! roll a film runs to the end of the file and an episode may follow with a
//! scene. `ffmpeg` decodes the keyframes of the final stretch as tiny grayscale
//! frames at one per second; the pure half scores each frame and finds the run.

use std::ffi::OsString;
use std::path::Path;
use std::process::{Command, Stdio};

use anyhow::{Context, Result, bail};
use kroma_media::ffmpeg_gate::Footprint;
use kroma_media::input;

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

/// Read the final stretch of the film at `path`, `duration_ms` long, paced so
/// a heavy file leaves its disk to the viewers.
pub fn scan_film_tail(path: &Path, duration_ms: u64, need: Footprint) -> Result<FilmTail> {
    let duration_s = duration_ms as f64 / 1000.0;
    let window_s = (duration_s * WINDOW_FRACTION)
        .clamp(MIN_WINDOW_S, MAX_WINDOW_S)
        .min(duration_s);
    let window_start_s = duration_s - window_s;
    let mut args = pace(path, duration_s);
    args.extend(decode_args(path, window_start_s));
    Ok(FilmTail {
        start_ms: (window_start_s * 1000.0) as u64,
        end_ms: duration_ms,
        frames: run_scan(args, need, path)?,
    })
}

/// Score one frame a second of `path` from `window_start_s` to its end,
/// decoding keyframes only.
pub fn scan_tail(path: &Path, window_start_s: f64, need: Footprint) -> Result<Vec<FrameStats>> {
    run_scan(decode_args(path, window_start_s), need, path)
}

fn run_scan(args: Vec<OsString>, need: Footprint, path: &Path) -> Result<Vec<FrameStats>> {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(args).stdout(Stdio::piped()).stderr(Stdio::null());
    let out = {
        let _permit = kroma_media::ffmpeg_gate::acquire(need);
        let _released = kroma_media::page_cache::release_while_reading(path);
        cmd.output().context("spawn ffmpeg for the credits scan")?
    };
    if !out.status.success() {
        bail!("ffmpeg exited with {}", out.status);
    }
    let frames: Vec<FrameStats> = out
        .stdout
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
    readrate(bytes_per_s)
        .map(|rate| {
            vec![
                OsString::from("-readrate"),
                OsString::from(format!("{rate:.2}")),
            ]
        })
        .unwrap_or_default()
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
mod tests {
    use super::*;
    use crate::services::markers::test_support::{credits_clip, scene_clip};

    fn frame(fill: u8, text_rows: usize) -> Vec<u8> {
        let mut gray = vec![fill; FRAME_BYTES];
        for row in 0..text_rows {
            let y = (row * 4 + 2) % HEIGHT;
            for x in (0..WIDTH).step_by(3) {
                gray[y * WIDTH + x] = 230;
            }
        }
        gray
    }

    fn black() -> FrameStats {
        frame_stats(&frame(5, 0))
    }

    fn credits() -> FrameStats {
        frame_stats(&frame(5, 12))
    }

    fn scene() -> FrameStats {
        let mut gray = vec![120u8; FRAME_BYTES];
        for (i, p) in gray.iter_mut().enumerate() {
            *p = 90 + (i % 7) as u8 * 5;
        }
        frame_stats(&gray)
    }

    fn night() -> FrameStats {
        let mut gray = vec![20u8; FRAME_BYTES];
        for (i, p) in gray.iter_mut().enumerate() {
            *p = 15 + (i % 5) as u8 * 3;
        }
        frame_stats(&gray)
    }

    #[test]
    fn text_on_a_dark_ground_scores_dark_and_edgy_while_a_scene_does_neither() {
        assert_eq!(credits().look(FILM_TEXT), Look::Text);
        assert_eq!(credits().look(EPISODE_TEXT), Look::Text);
        assert_eq!(black().look(FILM_TEXT), Look::Black);
        assert_eq!(scene().look(EPISODE_TEXT), Look::Scene);
        assert_ne!(night().look(EPISODE_TEXT), Look::Text);
    }

    #[test]
    fn one_line_of_text_is_an_episode_credit_but_too_sparse_for_a_film() {
        let line = frame_stats(&frame(5, 1));

        assert_eq!(line.look(EPISODE_TEXT), Look::Text);
        assert_eq!(line.look(FILM_TEXT), Look::Scene);
    }

    #[test]
    fn text_over_a_lit_band_is_a_film_credit_but_not_an_episode_one() {
        let mut gray = frame(5, 12);
        gray[68 * WIDTH..].fill(120);

        let lit = frame_stats(&gray);

        assert_eq!(lit.look(FILM_TEXT), Look::Text);
        assert_eq!(lit.look(EPISODE_TEXT), Look::Scene);
    }

    #[test]
    fn the_credits_start_where_the_text_begins_and_the_tail_stays_dark() {
        let mut frames = vec![scene(); 600];
        frames.extend(vec![credits(); 400]);

        assert_eq!(credits_start(&frames), Some(600));
    }

    #[test]
    fn the_start_snaps_back_onto_the_fade_to_black() {
        let mut frames = vec![scene(); 600];
        frames.extend(vec![black(); 3]);
        frames.extend(vec![credits(); 400]);

        assert_eq!(credits_start(&frames), Some(600));
    }

    #[test]
    fn a_scene_after_the_credits_does_not_move_the_start() {
        let mut frames = vec![scene(); 600];
        frames.extend(vec![credits(); 300]);
        frames.extend(vec![scene(); 60]);
        frames.extend(vec![credits(); 40]);

        assert_eq!(credits_start(&frames), Some(600));
    }

    #[test]
    fn an_episode_credits_roll_ends_where_the_scene_after_it_begins() {
        let mut frames = vec![scene(); 400];
        frames.extend(vec![black(); 2]);
        frames.extend(vec![credits(); 30]);
        frames.extend(vec![scene(); 60]);

        assert_eq!(last_credits_run(&frames, 20), Some((400, 432)));
    }

    #[test]
    fn the_last_roll_long_enough_is_the_credits_and_a_short_card_is_not() {
        let mut frames = vec![scene(); 100];
        frames.extend(vec![credits(); 40]);
        frames.extend(vec![scene(); 200]);
        frames.extend(vec![credits(); 25]);
        frames.extend(vec![scene(); 30]);
        frames.extend(vec![credits(); 8]);

        assert_eq!(last_credits_run(&frames, 20), Some((340, 365)));
    }

    #[test]
    fn a_roll_with_a_short_gap_is_one_roll_and_a_picture_has_none() {
        let mut frames = vec![scene(); 50];
        frames.extend(vec![credits(); 12]);
        frames.extend(vec![scene(); 3]);
        frames.extend(vec![credits(); 12]);

        assert_eq!(last_credits_run(&frames, 20), Some((50, 77)));
        assert_eq!(last_credits_run(&vec![night(); 300], 20), None);
    }

    #[test]
    fn a_short_title_card_or_a_dark_ending_is_not_the_credits() {
        let mut card = vec![scene(); 900];
        card.extend(vec![credits(); 30]);
        card.extend(vec![scene(); 70]);
        let mut dark = vec![scene(); 600];
        dark.extend(vec![night(); 400]);

        assert_eq!(credits_start(&card), None);
        assert_eq!(credits_start(&dark), None);
        assert_eq!(credits_start(&[]), None);
    }

    #[test]
    fn a_picture_of_nothing_but_credits_is_read_as_credits_from_its_first_frame() {
        let dir = kroma_testing::temp_dir("credits-scan");
        let clip = credits_clip(dir.path(), 70);

        let tail = scan_film_tail(&clip, 70_000, Footprint::LIGHT).unwrap();

        assert_eq!(tail.credits_ms(), Some(0));
    }

    #[test]
    fn a_picture_that_is_a_picture_carries_no_credits_however_long_it_runs() {
        let dir = kroma_testing::temp_dir("credits-scene");
        let clip = scene_clip(dir.path(), 70);

        let tail = scan_film_tail(&clip, 70_000, Footprint::LIGHT).unwrap();

        assert_eq!(tail.credits_ms(), None);
    }

    #[test]
    fn a_window_that_opens_past_the_end_of_the_file_decodes_nothing() {
        let dir = kroma_testing::temp_dir("credits-window");
        let clip = scene_clip(dir.path(), 5);

        let refused = scan_film_tail(&clip, 3_600_000, Footprint::LIGHT);

        assert!(refused.is_err());
    }

    #[test]
    fn a_film_nothing_can_open_fails_the_scan_rather_than_reporting_no_credits() {
        let refused = scan_film_tail(Path::new("/nowhere/absent.mkv"), 70_000, Footprint::LIGHT);

        assert!(refused.is_err());
    }

    #[test]
    fn a_heavy_file_is_read_at_a_capped_pace_and_a_light_one_at_full_speed() {
        assert_eq!(readrate(PACE_BYTES_PER_S / 8.0), Some(8.0));
        assert_eq!(readrate(PACE_BYTES_PER_S * 4.0), Some(1.0));
        assert_eq!(readrate(PACE_BYTES_PER_S / 32.0), None);
        assert_eq!(readrate(0.0), None);
    }

    #[test]
    fn the_decoder_seeks_first_keeps_keyframes_only_and_drops_the_sound() {
        let args: Vec<String> = decode_args(Path::new("/media/film.mkv"), 5400.0)
            .into_iter()
            .map(|a| a.to_string_lossy().to_string())
            .collect();
        let at = |flag: &str| args.iter().position(|a| a == flag).unwrap();

        assert!(at("-skip_frame") < at("/media/film.mkv"));
        assert!(at("-ss") < at("/media/film.mkv"));
        assert_eq!(args[at("-ss") + 1], "5400.000");
        assert!(at("-an") > at("/media/film.mkv"));
        assert!(args[at("-vf") + 1].starts_with("fps=1,scale=160:90"));
    }
}
