use std::path::{Path, PathBuf};
use std::process::Command;

/// Five seconds of colour bars and a tone at `<dir>/clip.mp4`, keyframed every
/// second so a seek has somewhere to land. Needs `ffmpeg` on PATH, which every
/// job that runs these tests installs.
pub fn clip(dir: &Path) -> PathBuf {
    let at = dir.join("clip.mp4");
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(["-f", "lavfi", "-i", "testsrc=size=320x180:rate=15:duration=5"])
        .args(["-f", "lavfi", "-i", "sine=frequency=440:duration=5"])
        .args(["-c:v", "libx264", "-g", "15", "-pix_fmt", "yuv420p"])
        .args(["-c:a", "aac", "-shortest"])
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture clip");
    at
}

/// [`clip`] over and over for ten minutes, at `<dir>/film.mp4`: long enough for
/// a program that reads it at the speed of a film to still be at it.
pub fn film(dir: &Path) -> PathBuf {
    let at = dir.join("film.mp4");
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y", "-stream_loop", "119"])
        .arg("-i")
        .arg(clip(dir))
        .args(["-c", "copy"])
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    at
}

/// The film at `film` in a Matroska file beside it, written as if it was watched
/// meanwhile: nothing in it says where its pictures are.
pub fn unindexed(film: &Path) -> PathBuf {
    let at = film.with_extension("unindexed.mkv");
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y", "-i"])
        .arg(film)
        .args(["-map", "0", "-c", "copy", "-live", "1"])
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    at
}
