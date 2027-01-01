use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicUsize, Ordering};

use kroma_testing::{TempDir, temp_dir};

use super::*;
use crate::VideoEngine;
use crate::audio::Decoding;
use crate::input;

const SPEECH: Pcm = Pcm { sample_rate: 16_000, channels: 1, format: SampleFormat::F32le };
const SECOND: usize = 16_000;

// Two seconds of a tone that begins when the picture is a second old.
fn film(sound: &str) -> (TempDir, PathBuf) {
    let dir = temp_dir("audio-by-kv1");
    let at = dir.path().join("film.mkv");
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin"])
        .args(input::generated("testsrc=size=64x36:rate=25:duration=4"))
        .args(["-itsoffset", "1"])
        .args(input::generated("sine=frequency=1000:duration=2:sample_rate=48000"))
        .args(["-c:v", "libx264", "-g", "25", "-c:a", sound])
        .arg(&at)
        .status();
    assert!(made.is_ok_and(|status| status.success()));
    (dir, at)
}

fn decoded(film: &Path, (engine, pcm): (VideoEngine, Pcm)) -> Result<Vec<u8>, String> {
    let out = film.with_extension("pcm");
    let decoding = Decoding { engine, cancel: &|| false };
    let written = decoding.write((film, 0), pcm, &out)?;
    let all = std::fs::read(&out).map_err(|error| error.to_string())?;
    assert_eq!(all.len() as u64, written);
    Ok(all)
}

fn samples(all: &[u8]) -> Vec<f32> {
    all.as_chunks().0.iter().map(|sample| f32::from_le_bytes(*sample)).collect()
}

fn loudest(sound: &[f32]) -> f32 {
    sound.iter().fold(0.0, |most, sample| most.max(sample.abs()))
}

#[test]
fn what_is_heard_at_a_moment_of_the_film_is_at_that_moment_of_the_sound() {
    let (_dir, film) = film("ac3");

    let sound = samples(&decoded(&film, (VideoEngine::Kv1, SPEECH)).expect("a film of ours"));

    assert!(sound.len().abs_diff(3 * SECOND) < SECOND / 20, "{}", sound.len());
    assert!(loudest(&sound[..SECOND - SECOND / 50]) < 0.001);
    assert!(loudest(&sound[SECOND + SECOND / 10..]) > 0.05);
}

#[test]
fn sixteen_bits_hold_the_same_sound() {
    let (_dir, film) = film("ac3");
    let bits = Pcm { format: SampleFormat::S16le, ..SPEECH };

    let sound = samples(&decoded(&film, (VideoEngine::Kv1, SPEECH)).expect("a film of ours"));
    let held = decoded(&film, (VideoEngine::Kv1, bits)).expect("a film of ours");

    let held = held.as_chunks().0.iter().map(|sample| i16::from_le_bytes(*sample));
    let sound = sound.iter().map(|sample| (sample * 32_768.0).round_ties_even() as i16);
    assert!(held.eq(sound));
}

#[test]
fn ffmpeg_decodes_what_kv1_does_not_read_and_what_is_wanted_in_stereo() {
    let (_read, read) = film("ac3");
    let (_dir, film) = film("pcm_s16le");
    let stereo = Pcm { channels: 2, ..SPEECH };

    let unread = decoded(&film, (VideoEngine::Kv1, SPEECH));
    let in_two = decoded(&read, (VideoEngine::Kv1, stereo));

    assert_eq!(unread, decoded(&film, (VideoEngine::Ffmpeg, SPEECH)));
    assert_eq!(in_two, decoded(&read, (VideoEngine::Ffmpeg, stereo)));
}

#[test]
fn a_track_called_off_midway_leaves_nothing_behind() {
    const LATER: usize = 8;
    let (dir, film) = film("ac3");
    let asked = AtomicUsize::new(0);
    let decoding = Decoding {
        engine: VideoEngine::Kv1,
        cancel: &|| asked.fetch_add(1, Ordering::Relaxed) > LATER,
    };

    let written = decoding.write((&film, 0), SPEECH, &dir.path().join("pcm"));

    assert_eq!(written, Err("cancelled".to_owned()));
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
}

#[test]
fn a_shape_no_decode_writes_is_refused_by_either() {
    let (_dir, film) = film("ac3");
    let pcm = Pcm { sample_rate: 1, ..SPEECH };

    let refused = decoded(&film, (VideoEngine::Kv1, pcm));

    assert!(refused.unwrap_err().contains("1 Hz"));
}
