use std::path::{Path, PathBuf};
use std::process::Command;

use kroma_media::input;

/// `len` fingerprint items that no other `seed` shares.
pub(crate) fn print(len: usize, seed: u32) -> Vec<u32> {
    let mut x = seed.wrapping_mul(2_654_435_761).wrapping_add(1);
    (0..len)
        .map(|_| {
            x = x.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            x
        })
        .collect()
}

/// `secs` of mono audio at the fingerprint's rate that no other `seed` plays:
/// notes of random pitch and length, like a score rather than a test tone.
pub(crate) fn melody(seed: u32, secs: f32) -> Vec<i16> {
    const RATE: f32 = 11_025.0;
    let notes = print((secs * 8.0) as usize + 1, seed);
    let mut out = Vec::with_capacity((secs * RATE) as usize);
    for note in notes {
        let len = ((0.15 + f32::from((note & 0xff) as u8) / 600.0) * RATE) as usize;
        let hz = 110.0 * 2f32.powf(((note >> 8) % 36) as f32 / 12.0);
        let room = ((secs * RATE) as usize).saturating_sub(out.len());
        out.extend((0..len.min(room)).map(|i| {
            let t = i as f32 / RATE;
            (9_000.0 * (std::f32::consts::TAU * hz * t).sin() * (-2.0 * t).exp()) as i16
        }));
    }
    out
}

/// An episode made of `parts` one after the other, written as a mono WAV at
/// `path`. Returns its length in ms.
pub(crate) fn episode_wav(path: &Path, parts: &[Vec<i16>]) -> u64 {
    let samples = parts.concat();
    crate::test_support::write_wav(path, 1, &samples);
    samples.len() as u64 * 1000 / 11_025
}

/// The `seconds` of an episode in the WAV file `sound`, with a picture, as a film
/// KV1 reads.
pub(crate) fn with_a_picture(sound: &Path, seconds: f64) -> PathBuf {
    let film = sound.with_extension("mkv");
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated(&format!("color=c=black:s=64x36:r=5:d={seconds}")))
        .args(input::file(sound))
        .args(["-c:v", "libx264", "-g", "10"])
        .args(["-c:a", "ac3", "-ar", "48000", "-ac", "2"])
        .arg(&film)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write {}", film.display());
    film
}
