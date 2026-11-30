//! Audio-fingerprint intro/credits detection (Jellyfin "Intro Skipper" style).
//!
//! `ffmpeg` decodes a window of mono PCM and `rusty-chromaprint` turns it into a
//! Chromaprint fingerprint, which `season` aligns across a season's episodes.

use std::ffi::OsString;
use std::path::Path;
use std::process::{Command, Stdio};

use anyhow::{Context, Result, bail};
use kroma_media::ffmpeg_gate::Footprint;
use kroma_media::input;
use rusty_chromaprint::{Configuration, Fingerprinter};

/// Chromaprint config (preset_test1 ≈ standard fpcalc). Cheap to build.
pub fn config() -> Configuration {
    Configuration::preset_test1()
}

/// Seconds of audio one fingerprint item covers.
pub fn item_s() -> f32 {
    config().item_duration_in_seconds()
}

/// Which stretch of a file to fingerprint.
#[derive(Debug, Clone, Copy)]
pub struct Window {
    pub secs: u32,
    /// The last `secs` of the file rather than the first.
    pub from_end: bool,
    /// The probed length of the file, which anchors an end window.
    pub duration_s: f64,
}

/// A window's fingerprint, and where the window sits in the file, in seconds.
pub struct WindowFp {
    pub data: Vec<u32>,
    pub window_start_s: f64,
    pub len_s: f64,
}

/// Decode `window` of mono PCM from `path` and fingerprint it. An end window
/// keeps the last `secs` of what was decoded, so a file longer than its probed
/// duration still yields its real ending.
pub fn fingerprint_window(path: &Path, window: Window) -> Result<WindowFp> {
    let sr = config().sample_rate();
    let mut samples = decode(path, window, sr)?;
    let keep = (window.secs as usize * sr as usize).min(samples.len());
    let dropped = samples.len() - keep;
    if window.from_end {
        samples.drain(..dropped);
    } else {
        samples.truncate(keep);
    }
    let shift = if window.from_end {
        dropped as f64 / f64::from(sr)
    } else {
        0.0
    };
    Ok(WindowFp {
        data: fingerprint(&samples, sr)?,
        window_start_s: window_start_s(window.secs, window.from_end, window.duration_s) + shift,
        len_s: keep as f64 / f64::from(sr),
    })
}

fn decode(path: &Path, window: Window, sr: u32) -> Result<Vec<i16>> {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(decode_args(path, window.secs, window.from_end, sr))
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    let out = {
        let _permit = kroma_media::ffmpeg_gate::acquire(Footprint::LIGHT);
        let _released = kroma_media::page_cache::release_while_reading(path);
        cmd.output().context("spawn ffmpeg for fingerprint")?
    };
    if !out.status.success() {
        bail!("ffmpeg exited with {}", out.status);
    }
    let samples = samples_from_pcm(&out.stdout);
    if samples.is_empty() {
        bail!("no audio decoded from {}", path.display());
    }
    Ok(samples)
}

fn fingerprint(samples: &[i16], sr: u32) -> Result<Vec<u32>> {
    let cfg = config();
    let mut fp = Fingerprinter::new(&cfg);
    fp.start(sr, 1)
        .map_err(|e| anyhow::anyhow!("fingerprinter start: {e:?}"))?;
    fp.consume(samples);
    fp.finish();
    Ok(fp.fingerprint().to_vec())
}

// Seeking to the wrong end, or a sample rate that disagrees with the Chromaprint
// config, fails SILENTLY: wrong markers or fingerprints that never align, with
// no error anywhere.
fn decode_args(path: &Path, secs: u32, from_end: bool, sample_rate: u32) -> Vec<OsString> {
    let mut args: Vec<OsString> = Vec::new();
    // Audio-only decode is single-stream work; cap the decoder pool so marker
    // jobs never fan out threads across every core.
    args.extend(["-v", "error", "-nostdin", "-threads", "1"].map(OsString::from));
    // `-sseof` is an INPUT option: it has to come before `-i` or ffmpeg applies
    // it to the output and reads the file from the start.
    if from_end {
        args.push(OsString::from("-sseof"));
        args.push(OsString::from(format!("-{secs}")));
    }
    args.extend(input::file(path));
    // The end window is already bounded by the seek; `-t` there would cut it.
    if !from_end {
        args.push(OsString::from("-t"));
        args.push(OsString::from(secs.to_string()));
    }
    args.extend(["-vn", "-ac", "1", "-ar"].map(OsString::from));
    args.push(OsString::from(sample_rate.to_string()));
    args.extend(["-f", "s16le", "-"].map(OsString::from));
    args
}

// A trailing odd byte is a truncated sample and is dropped rather than read
// past the end of the buffer.
fn samples_from_pcm(bytes: &[u8]) -> Vec<i16> {
    bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|b| i16::from_le_bytes(*b))
        .collect()
}

// Clamped at zero: an episode shorter than the credits window would otherwise
// anchor at a negative time and push every marker before the start of the file.
fn window_start_s(secs: u32, from_end: bool, duration_s: f64) -> f64 {
    if from_end {
        (duration_s - f64::from(secs)).max(0.0)
    } else {
        0.0
    }
}

/// `secs` into a window that starts `window_start_s` into the file, in ms.
pub fn abs_ms(window_start_s: f64, secs: f32) -> u64 {
    ((window_start_s + f64::from(secs)) * 1000.0).max(0.0) as u64
}

#[cfg(test)]
mod tests {
    fn args(secs: u32, from_end: bool) -> Vec<String> {
        decode_args(Path::new("/media/ep.mkv"), secs, from_end, 11025)
            .into_iter()
            .map(|a| a.to_string_lossy().to_string())
            .collect()
    }

    fn window(secs: u32, from_end: bool, duration_s: f64) -> Window {
        Window {
            secs,
            from_end,
            duration_s,
        }
    }

    fn at(args: &[String], flag: &str) -> Option<usize> {
        args.iter().position(|a| a == flag)
    }

    #[test]
    fn the_intro_window_reads_the_first_seconds() {
        let a = args(30, false);
        assert!(
            at(&a, "-sseof").is_none(),
            "the start window must not seek: {a:?}"
        );
        let t = at(&a, "-t").expect("bounded by -t");
        assert_eq!(a[t + 1], "30");
    }

    #[test]
    fn the_credits_window_seeks_from_the_end_instead_of_bounding_the_duration() {
        // `-t 30` after a `-sseof -30` would cut the window at the file's own
        // end anyway, but the seek is what makes it the LAST thirty seconds.
        let a = args(30, true);
        let s = at(&a, "-sseof").expect("seeks from the end");
        assert_eq!(a[s + 1], "-30");
        assert!(
            at(&a, "-t").is_none(),
            "the end window is bounded by the seek: {a:?}"
        );
    }

    #[test]
    fn the_seek_precedes_the_input() {
        // `-sseof` is an INPUT option. After `-i` ffmpeg applies it to the
        // output and reads the file from the start - the credits fingerprint
        // would then be of the intro, and every credits marker would be wrong.
        let a = args(30, true);
        assert!(
            at(&a, "-sseof").unwrap() < at(&a, "/media/ep.mkv").unwrap(),
            "{a:?}"
        );
    }

    #[test]
    fn the_decode_matches_what_chromaprint_was_configured_for() {
        // Mono, and at the configuration's own sample rate. A mismatch does not
        // error: it produces fingerprints that never align with each other, so
        // the detector silently finds no intro in any show.
        let a = args(30, false);
        let ac = at(&a, "-ac").unwrap();
        assert_eq!(a[ac + 1], "1");
        let ar = at(&a, "-ar").unwrap();
        assert_eq!(a[ar + 1], "11025");
        assert_eq!(a[ar + 1], config().sample_rate().to_string());
        assert_eq!(a[at(&a, "-f").unwrap() + 1], "s16le");
        assert_eq!(a.last().unwrap(), "-");
    }

    #[test]
    fn video_is_dropped_and_the_decoder_stays_on_one_thread() {
        let a = args(30, false);
        assert!(a.contains(&"-vn".to_string()), "{a:?}");
        assert_eq!(a[at(&a, "-threads").unwrap() + 1], "1");
    }

    #[test]
    fn the_file_is_passed_through_untouched() {
        // Paths with spaces or non-UTF-8 bytes reach ffmpeg as-is; building the
        // argv as strings would mangle them.
        let a = decode_args(Path::new("/media/Le Fabuleux Destin.mkv"), 30, false, 11025);
        assert!(
            a.iter().any(|x| x == "/media/Le Fabuleux Destin.mkv"),
            "{a:?}"
        );
    }

    #[test]
    fn a_file_with_no_decodable_audio_fails_instead_of_fingerprinting_silence() {
        let dir = kroma_testing::temp_dir("fingerprint");
        let broken = dir.path().join("not-media.mkv");
        std::fs::write(&broken, b"this is not a container").unwrap();

        assert!(fingerprint_window(&broken, window(30, false, 1800.0)).is_err());
        assert!(fingerprint_window(&broken, window(30, true, 1800.0)).is_err());
        assert!(
            fingerprint_window(&dir.path().join("absent.mkv"), window(30, false, 1800.0)).is_err()
        );
    }

    #[test]
    fn a_decodable_window_fingerprints_and_remembers_where_it_began() {
        let dir = kroma_testing::temp_dir("fingerprint-tone");
        let media = dir.path().join("tone.wav");
        crate::test_support::write_test_wav(&media, 8.0, 1);

        let intro =
            fingerprint_window(&media, window(4, false, 8.0)).expect("the first seconds decode");
        assert!(!intro.data.is_empty());
        assert_eq!(intro.window_start_s, 0.0);

        let credits =
            fingerprint_window(&media, window(4, true, 8.0)).expect("the last seconds decode");
        assert!(!credits.data.is_empty());
        assert_eq!(credits.window_start_s, 4.0);
        assert!((credits.len_s - 4.0).abs() < 0.05, "{}", credits.len_s);
    }

    #[test]
    fn a_container_ffmpeg_reads_but_finds_no_samples_in_is_an_error_not_an_empty_print() {
        let dir = kroma_testing::temp_dir("fingerprint-silent");
        let media = dir.path().join("nothing.wav");
        crate::test_support::write_test_wav(&media, 0.0, 1);

        assert!(fingerprint_window(&media, window(4, false, 8.0)).is_err());
    }

    #[test]
    fn samples_are_read_little_endian() {
        // ffmpeg writes s16le; reading it big-endian yields plausible-looking
        // noise that fingerprints to nothing in common.
        assert_eq!(samples_from_pcm(&[0x01, 0x00, 0x00, 0x80]), [1, -32768]);
    }

    #[test]
    fn a_truncated_trailing_byte_is_dropped_rather_than_read_past() {
        assert_eq!(samples_from_pcm(&[0x01, 0x00, 0x7f]), [1]);
        assert!(samples_from_pcm(&[0x7f]).is_empty());
        assert!(samples_from_pcm(&[]).is_empty());
    }

    #[test]
    fn the_intro_window_is_anchored_at_the_start_of_the_file() {
        assert_eq!(window_start_s(30, false, 1800.0), 0.0);
    }

    #[test]
    fn the_credits_window_is_anchored_that_far_from_the_end() {
        assert_eq!(window_start_s(30, true, 1800.0), 1770.0);
    }

    #[test]
    fn an_episode_shorter_than_the_window_still_anchors_at_zero() {
        assert_eq!(window_start_s(30, true, 10.0), 0.0);
    }

    use super::*;

    #[test]
    fn abs_ms_anchors_to_window() {
        assert_eq!(abs_ms(0.0, 12.0), 12_000); // intro window starts at 0
        assert_eq!(abs_ms(1200.0, 15.0), 1_215_000); // end window offset added
    }

    #[test]
    fn the_chromaprint_config_is_the_fpcalc_preset() {
        // The stored fingerprints are only comparable to each other under the
        // SAME configuration; changing this silently invalidates every marker
        // already computed.
        let cfg = config();
        assert_eq!(
            cfg.sample_rate(),
            Configuration::preset_test1().sample_rate()
        );
    }
}
