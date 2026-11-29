use std::path::{Path, PathBuf};
use std::process::Command;

use kroma_media::input;

use crate::services::markers::video::{HEIGHT, WIDTH};
use crate::services::playback::Ping;
use crate::state::SharedState;

const EVERY_FRAME_A_KEYFRAME: [&str; 2] = ["-g", "1"];

fn render(at: &Path, source: &str) -> PathBuf {
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated(source))
        .args(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
        .args(EVERY_FRAME_A_KEYFRAME)
        .arg(at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write {}", at.display());
    at.to_path_buf()
}

/// `seconds` of colour bars: a picture, never credits.
pub(super) fn scene_clip(dir: &Path, seconds: u32) -> PathBuf {
    render(
        &dir.join("scene.mp4"),
        &format!("testsrc=size={WIDTH}x{HEIGHT}:rate=1:duration={seconds}"),
    )
}

/// `seconds` of rolling credits: dark, with a dense grid where the small text
/// would be. Rendered at the size the scan decodes to, so the grid survives the
/// scale rather than averaging into grey.
pub(super) fn credits_clip(dir: &Path, seconds: u32) -> PathBuf {
    render(
        &dir.join("credits.mp4"),
        &format!("color=c=black:s={WIDTH}x{HEIGHT}:r=1:d={seconds},drawgrid=w=20:h=30:t=1:c=white"),
    )
}

/// `len` fingerprint items that no other `seed` shares.
pub(super) fn print(len: usize, seed: u32) -> Vec<u32> {
    let mut x = seed.wrapping_mul(2_654_435_761).wrapping_add(1);
    (0..len)
        .map(|_| {
            x = x.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            x
        })
        .collect()
}

/// `parts` one after the other, as one window.
pub(super) fn spliced(parts: &[&[u32]]) -> Vec<u32> {
    parts.concat()
}

/// `secs` of mono audio at the fingerprint's rate that no other `seed` plays:
/// notes of random pitch and length, like a score rather than a test tone.
pub(super) fn melody(seed: u32, secs: f32) -> Vec<i16> {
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
pub(super) fn episode_wav(path: &Path, parts: &[Vec<i16>]) -> u64 {
    let samples = parts.concat();
    crate::test_support::write_wav(path, 1, &samples);
    samples.len() as u64 * 1000 / 11_025
}

/// Starts a playback session named `watching` on `state`.
pub(super) fn someone_watches(state: &SharedState) {
    state.playback.upsert(
        Ping {
            session_id: "watching".into(),
            item_id: "movie".into(),
            position_ms: 0,
            duration_ms: None,
            state: "playing".into(),
            mode: "direct".into(),
            player: "web".into(),
            device: "browser".into(),
            audio: None,
            subtitle: None,
        },
        None,
        "viewer".into(),
        "127.0.0.1".into(),
        "LAN".into(),
        None,
    );
}
