//! EBU R128 loudness measurement: KV1's own meter where it has the switch and
//! reads the film, ffmpeg's `ebur128` filter otherwise (decode + meter, never
//! transcodes). One pass over the file measures the full mix; for 5.1+ tracks the
//! same decode also measures the centre channel alone (where dialogue lives),
//! which ffmpeg does through an `asplit` fork, so the file is read once.

use std::path::Path;
use std::process::Command;

use anyhow::{ensure, Context, Result};
use kroma_domain::{AudioAnalysis, AudioStream, AudioVerdict};
use kroma_media::ffmpeg_gate::{behind_playback, Footprint};
use kroma_media::ffmpeg_run::{run_read, Cancel, Terms};
use kroma_media::loudness::{self, Loudness};
use kroma_media::{input, page_cache, VideoEngine};
use tracing::debug;

// LRA above this (LU) = the "quiet dialogue, loud explosions" mix.
const LRA_HIGH: f64 = 15.0;
// Centre channel this far below the full mix (LU) = dialogue is buried.
const DIALOG_GAP: f64 = 8.0;

/// One `ebur128` summary: integrated loudness (LUFS), loudness range (LU) and
/// true peak (dBTP).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct LoudnessStats {
    pub integrated: f64,
    pub range: f64,
    pub true_peak: f64,
}

/// Full-mix measurement plus, for 5.1+ tracks, the centre channel alone.
#[derive(Debug, Clone, Copy)]
pub struct LoudnessResult {
    pub mix: LoudnessStats,
    pub dialog: Option<LoudnessStats>,
}

const MIX_METER: &str = "ebur128=peak=true:framelog=verbose";
const CENTRE_METER: &str = "ebur128=framelog=verbose";

/// Measure the loudness of `track` of `path` by `engine`, until `stop` calls it off.
/// Its channels decide whether a centre-channel measurement is worth having (5.1 and
/// up). Audio-only decode, gated on the process-wide ffmpeg budget. What KV1 does not
/// read goes to ffmpeg.
pub fn measure(
    path: &Path,
    track: &AudioStream,
    (engine, stop): (VideoEngine, Cancel<'_>),
) -> Result<LoudnessResult> {
    if engine == VideoEngine::Kv1 {
        match loudness::measure(path, track.index as usize, stop) {
            Ok(found) => return Ok(LoudnessResult::of(&found, track)),
            Err(why) => debug!(input = %path.display(), why, "its loudness is left to ffmpeg"),
        }
    }
    measure_by_ffmpeg(path, track, stop)
}

fn measure_by_ffmpeg(path: &Path, track: &AudioStream, stop: Cancel<'_>) -> Result<LoudnessResult> {
    let stderr = run_meters(path, &meter_args(track), stop)?;
    let mut summaries = parse_summaries(&stderr);
    ensure!(!summaries.is_empty(), "no ebur128 summary in ffmpeg output for {}", path.display());
    summaries.sort_by_key(|(idx, _)| *idx);
    Ok(LoudnessResult {
        mix: summaries[0].1,
        dialog: summaries.get(1).map(|(_, stats)| *stats),
    })
}

fn has_centre(track: &AudioStream) -> bool {
    track.channels.is_some_and(|channels| channels >= 5)
}

// The graph is built mix-first, so the mix meter always has the LOWER filter
// index: summaries are matched by index, not print order (ffmpeg flushes them
// in nondeterministic order).
fn meter_args(track: &AudioStream) -> Vec<String> {
    let audio_rel = track.index;
    let (graph, outputs): (String, &[&str]) = if has_centre(track) {
        (
            format!("[0:a:{audio_rel}]asplit=2[full][c];[full]{MIX_METER}[fo];[c]pan=mono|c0=FC,{CENTRE_METER}[co]"),
            &["[fo]", "[co]"],
        )
    } else {
        (format!("[0:a:{audio_rel}]{MIX_METER}[fo]"), &["[fo]"])
    };
    let mut args = vec!["-filter_complex".to_owned(), graph];
    for output in outputs {
        args.extend(["-map", output, "-f", "null", "-"].map(str::to_owned));
    }
    args
}

fn run_meters(path: &Path, meter_args: &[String], stop: Cancel<'_>) -> Result<String> {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-hide_banner", "-nostats", "-nostdin"]);
    cmd.args(["-v", "info", "-threads", "1"]);
    cmd.args(input::file(path));
    cmd.args(meter_args);
    behind_playback(&mut cmd);
    let _released = page_cache::release_while_reading(path);
    let written =
        run_read(cmd, &Terms::unhurried(Footprint::LIGHT, stop)).context("ffmpeg loudness pass")?;
    Ok(written.said)
}

fn parse_summaries(stderr: &str) -> Vec<(u32, LoudnessStats)> {
    let mut out: Vec<(u32, LoudnessStats)> = Vec::new();
    for line in stderr.lines() {
        if let Some(idx) = summary_index(line) {
            out.push((idx, LoudnessStats::SILENT));
        } else if let Some((_, stats)) = out.last_mut() {
            stats.read(line);
        }
    }
    out
}

fn summary_index(line: &str) -> Option<u32> {
    let (_, tail) = line.split_once("[Parsed_ebur128_")?;
    let (idx, rest) = tail.split_once(' ')?;
    if !rest.trim_end().ends_with("Summary:") {
        return None;
    }
    idx.parse().ok()
}

impl LoudnessResult {
    fn of(found: &Loudness, track: &AudioStream) -> Self {
        let dialog = LoudnessStats { integrated: to_a_tenth(found.middle), ..LoudnessStats::SILENT };
        Self {
            mix: LoudnessStats {
                integrated: to_a_tenth(found.all),
                range: to_a_tenth(found.range),
                true_peak: to_a_tenth(found.peak.max(LoudnessStats::SILENT.true_peak)),
            },
            dialog: has_centre(track).then_some(dialog),
        }
    }
}

// As far as ffmpeg tells it, for a file not to change its verdict with what read it.
fn to_a_tenth(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

impl LoudnessStats {
    // Silence reads as -70 LUFS and a -inf peak; the floors keep every value
    // finite, so it stays storable and JSON-serializable.
    const SILENT: Self = Self {
        integrated: -70.0,
        range: 0.0,
        true_peak: -99.0,
    };

    fn read(&mut self, line: &str) {
        let Some((key, value)) = line.split_once(':') else {
            return;
        };
        let Some(x) = value
            .split_whitespace()
            .next()
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|x| x.is_finite())
        else {
            return;
        };
        match key.trim() {
            "I" => self.integrated = x,
            "LRA" => self.range = x,
            "Peak" => self.true_peak = x,
            _ => {}
        }
    }
}

pub fn to_analysis(res: &LoudnessResult) -> AudioAnalysis {
    let dialog_lufs = res.dialog.map(|d| d.integrated);
    AudioAnalysis {
        lufs_i: res.mix.integrated,
        lra: res.mix.range,
        true_peak: res.mix.true_peak,
        dialog_lufs,
        verdict: verdict(res.mix.integrated, res.mix.range, dialog_lufs),
    }
}

// Buried dialogue outranks plain wide dynamics: it is the more actionable
// finding (the boost suggestion names dialogue explicitly).
fn verdict(mix_i: f64, lra: f64, dialog_i: Option<f64>) -> AudioVerdict {
    // A fully silent centre (-70 floor) means the "5.1" carries no real dialogue
    // channel; that's not a dialogue problem, skip the check.
    if dialog_i.is_some_and(|d| d > -69.0 && mix_i - d > DIALOG_GAP) {
        return AudioVerdict::QuietDialog;
    }
    if lra > LRA_HIGH {
        return AudioVerdict::HighDynamics;
    }
    AudioVerdict::Ok
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::thread;

    use super::*;

    const SURROUND: &str = r#"
[Parsed_ebur128_3 @ 0x7cbac14f00] Summary:

  Integrated loudness:
    I:         -26.8 LUFS
    Threshold: -36.8 LUFS

  Loudness range:
    LRA:         0.1 LU
    Threshold: -46.8 LUFS
    LRA low:   -26.8 LUFS
    LRA high:  -26.7 LUFS
[Parsed_ebur128_1 @ 0x7cbac14d80] Summary:

  Integrated loudness:
    I:         -19.1 LUFS
    Threshold: -29.1 LUFS

  Loudness range:
    LRA:        16.4 LU
    Threshold: -39.1 LUFS
    LRA low:   -29.2 LUFS
    LRA high:  -12.8 LUFS

  True peak:
    Peak:      -11.6 dBFS
[out#0/null @ 0x7cbac14240] video:0KiB audio:337497KiB subtitle:0KiB other streams:0KiB
"#;

    const SILENCE: &str = r#"
[Parsed_ebur128_0 @ 0x79b5029080] Summary:

  Integrated loudness:
    I:         -70.0 LUFS
    Threshold:   0.0 LUFS

  Loudness range:
    LRA:         0.0 LU
    Threshold:   0.0 LUFS
    LRA low:     0.0 LUFS
    LRA high:    0.0 LUFS

  True peak:
    Peak:       -inf dBFS
"#;

    fn sorted(stderr: &str) -> Vec<(u32, LoudnessStats)> {
        let mut summaries = parse_summaries(stderr);
        summaries.sort_by_key(|(idx, _)| *idx);
        summaries
    }

    #[test]
    fn the_mix_sorts_first_whatever_order_ffmpeg_printed_it_in() {
        let summaries = sorted(SURROUND);

        assert_eq!(
            summaries.iter().map(|(idx, _)| *idx).collect::<Vec<_>>(),
            [1, 3]
        );
        assert!((summaries[0].1.integrated - -19.1).abs() < 1e-9);
        assert!((summaries[1].1.integrated - -26.8).abs() < 1e-9);
    }

    #[test]
    fn a_summary_reads_its_range_and_true_peak_but_not_the_thresholds() {
        let summaries = sorted(SURROUND);

        let mix = summaries[0].1;
        assert!((mix.range - 16.4).abs() < 1e-9);
        assert!((mix.true_peak - -11.6).abs() < 1e-9);
    }

    #[test]
    fn a_silent_track_keeps_finite_floors() {
        let summaries = parse_summaries(SILENCE);

        assert_eq!(summaries.len(), 1);
        assert!((summaries[0].1.integrated - -70.0).abs() < 1e-9);
        assert!((summaries[0].1.true_peak - -99.0).abs() < 1e-9);
    }

    #[test]
    fn output_with_no_summary_reads_nothing() {
        let stderr = "[Parsed_ebur128_0 @ 0x0] t: 0.1  TARGET:-23 LUFS    M:-120.7 S:-120.7     I: -70.0 LUFS\n";

        assert!(parse_summaries(stderr).is_empty());
    }

    #[test]
    fn verdict_policy() {
        assert_eq!(verdict(-23.0, 9.0, Some(-25.0)), AudioVerdict::Ok);
        assert_eq!(verdict(-23.0, 18.5, None), AudioVerdict::HighDynamics);
        assert_eq!(verdict(-9.0, 18.5, Some(-31.6)), AudioVerdict::QuietDialog);
        assert_eq!(verdict(-23.0, 9.0, Some(-70.0)), AudioVerdict::Ok);
    }

    #[test]
    fn a_mix_right_at_a_limit_is_a_good_one() {
        assert_eq!(verdict(-20.0, 15.0, Some(-28.0)), AudioVerdict::Ok);
        assert_eq!(
            verdict(-20.0, 15.1, Some(-28.0)),
            AudioVerdict::HighDynamics
        );
        assert_eq!(verdict(-20.0, 15.0, Some(-28.1)), AudioVerdict::QuietDialog);
        assert_eq!(verdict(-20.0, 15.0, Some(-69.0)), AudioVerdict::Ok);
    }

    #[test]
    fn the_centre_is_measured_alone_from_five_channels_up() {
        let centre = |channels| {
            let track = AudioStream { channels, ..AudioStream::default() };
            meter_args(&track)[1].contains("FC")
        };

        assert!(centre(Some(5)));
        assert!(!centre(Some(4)));
        assert!(!centre(None));
    }

    #[test]
    fn what_kv1_found_is_told_as_ffmpeg_tells_it() {
        let found = Loudness { all: -23.04, middle: -27.06, range: 7.96, peak: f64::NEG_INFINITY };
        let track = |channels| AudioStream { channels: Some(channels), ..AudioStream::default() };

        let surround = LoudnessResult::of(&found, &track(6));
        let stereo = LoudnessResult::of(&found, &track(2));

        let mix = LoudnessStats { integrated: -23.0, range: 8.0, true_peak: -99.0 };
        let dialog = LoudnessStats { integrated: -27.1, ..LoudnessStats::SILENT };
        assert_eq!((surround.mix, surround.dialog), (mix, Some(dialog)));
        assert_eq!((stereo.mix, stereo.dialog), (mix, None));
    }

    // KV1 reads a film on a thread of its own, behind everything else.
    fn is_read_apart(film: &Path, engine: VideoEngine) -> bool {
        let here = thread::current().id();
        let apart = AtomicBool::new(false);
        let stop = || {
            apart.fetch_or(thread::current().id() != here, Ordering::Relaxed);
            false
        };
        let track = AudioStream { channels: Some(2), ..AudioStream::default() };
        measure(film, &track, (engine, &stop)).expect("a film both read");
        apart.into_inner()
    }

    #[test]
    fn a_film_is_measured_by_the_engine_it_is_given_to() {
        let dir = kroma_testing::temp_dir("measured");
        let film = dir.path().join("film.mkv");
        crate::test_support::write_test_film(&film, 2.0, 2);

        assert!(is_read_apart(&film, VideoEngine::Kv1));
        assert!(!is_read_apart(&film, VideoEngine::Ffmpeg));
    }
}
