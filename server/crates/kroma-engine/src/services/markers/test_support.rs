use std::path::{Path, PathBuf};
use std::process::Command;

use kroma_media::input;

use crate::services::markers::video::{HEIGHT, WIDTH};
use crate::state::SharedState;

const EVERY_FRAME_A_KEYFRAME: [&str; 2] = ["-g", "1"];

const LEANING_BACK: [&str; 2] = [
    "-x264-params",
    "open-gop=1:keyint=10:min-keyint=10:scenecut=0:bframes=3:b-pyramid=none",
];

fn render(at: &Path, source: &str) -> PathBuf {
    render_as(EVERY_FRAME_A_KEYFRAME, at, source)
}

fn render_as(coded: [&str; 2], at: &Path, source: &str) -> PathBuf {
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated(source))
        .args(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
        .args(coded)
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
    render(&dir.join("credits.mp4"), &credits_of(seconds))
}

/// [`credits_clip`] as a disc holds a film: a decoder given its keyframes alone
/// shows next to none of them.
pub(super) fn disc_credits_clip(dir: &Path, seconds: u32) -> PathBuf {
    let at = dir.join("disc-credits.mkv");
    render_as(LEANING_BACK, &at, &credits_of(seconds))
}

fn credits_of(seconds: u32) -> String {
    format!("color=c=black:s={WIDTH}x{HEIGHT}:r=1:d={seconds},drawgrid=w=20:h=30:t=1:c=white")
}

/// `parts` one after the other, as one window.
pub(super) fn spliced(parts: &[&[u32]]) -> Vec<u32> {
    parts.concat()
}

/// Starts a playback session named `watching` on `state`.
pub(super) fn someone_watches(state: &SharedState) {
    let beat = crate::services::playback::Ping {
        session_id: "watching".into(),
        state: "playing".into(),
        ..Default::default()
    };
    state.playback.upsert(beat, Default::default(), None);
}
