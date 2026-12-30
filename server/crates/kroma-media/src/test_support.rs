use std::path::{Path, PathBuf};
use std::process::Command;

use crate::input;

/// The film at `film` in a Matroska file beside it, written as if it was watched
/// meanwhile: nothing in it says where its pictures are.
pub fn unindexed(film: &Path) -> PathBuf {
    let at = film.with_extension("unindexed.mkv");
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::file(film))
        .args(["-map", "0", "-c", "copy", "-live", "1"])
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    at
}
