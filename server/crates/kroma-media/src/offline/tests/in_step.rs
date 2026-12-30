use std::path::{Path, PathBuf};
use std::process::Command;

use super::{Prepared, Video, file_of, recipe};
use crate::input;

const NOT_NOTICED: f64 = 0.03;

fn film_whose_sound_starts_after(seconds: &str, dir: &Path) -> PathBuf {
    let path = dir.join("film.mkv");
    let ran = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated("testsrc=size=64x48:rate=24:duration=6"))
        .args(["-itsoffset", seconds])
        .args(input::generated("sine=frequency=440:duration=5"))
        .args(["-c:v", "libx264", "-bf", "3", "-g", "48", "-c:a", "ac3"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(ran.success(), "ffmpeg could not write the fixture film");
    path
}

fn start_of(file: &Path, stream: &str) -> f64 {
    let out = Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", stream])
        .args(["-show_entries", "stream=start_time", "-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&out.stdout).trim().parse().unwrap()
}

fn sound_after_picture(file: &Path) -> f64 {
    start_of(file, "a:0") - start_of(file, "v:0")
}

async fn moved_by_a_download(sound_starts_after: &str) -> f64 {
    let dir = kroma_testing::temp_dir("offline-in-step");
    let source = film_whose_sound_starts_after(sound_starts_after, dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = recipe(&source, Video::Copy { hevc: false });

    let _ = prepared.prepare(wanted.clone(), 0).await;
    let made = file_of(&prepared, &wanted).await;

    sound_after_picture(&made) - sound_after_picture(&source)
}

#[tokio::test]
async fn the_sound_of_a_download_keeps_step_with_its_picture() {
    let moved = moved_by_a_download("0").await;

    assert!(moved.abs() < NOT_NOTICED, "{moved}");
}

#[tokio::test]
async fn a_sound_that_starts_after_the_picture_still_does_in_a_download() {
    let moved = moved_by_a_download("0.8").await;

    assert!(moved.abs() < NOT_NOTICED, "{moved}");
}
