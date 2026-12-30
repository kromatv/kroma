use std::path::{Path, PathBuf};
use std::process::Command;

use super::light::light;
use super::{Prepared, Recipe, Video, file_of, recipe};
use crate::input;

const NOT_NOTICED: f64 = 0.03;
const HEARD_A_SECOND: usize = 48_000;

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

/// A film that can be begun once a second and is silent until its fifth.
fn film_heard_from_its_fifth_second(dir: &Path) -> PathBuf {
    let path = dir.join("film.mkv");
    let ran = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated("testsrc=size=64x48:rate=25:duration=20"))
        .args(["-itsoffset", "0.8"])
        .args(input::generated("aevalsrc=gte(t\\,4.2)*sin(2764*t):sample_rate=48000:duration=18"))
        .args(["-c:v", "libx264", "-bf", "3", "-g", "25", "-c:a", "ac3"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(ran.success(), "ffmpeg could not write the fixture film");
    path
}

fn first_heard(file: &Path) -> f64 {
    let out = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-copyts"])
        .args(input::file(file))
        .args(["-map", "0:a:0", "-af", "aresample=48000:async=1:first_pts=0"])
        .args(["-ac", "1", "-f", "s16le", "pipe:1"])
        .output()
        .expect("run ffmpeg");
    let (samples, _) = out.stdout.as_chunks::<2>();
    let samples = samples.iter().map(|two| i16::from_le_bytes(*two));
    let silent = samples.take_while(|sample| sample.unsigned_abs() < 1_000).count();
    silent as f64 / HEARD_A_SECOND as f64
}

#[tokio::test]
async fn the_sound_of_a_film_made_light_in_pieces_is_heard_when_it_was() {
    let dir = kroma_testing::temp_dir("offline-in-step-light");
    let source = film_heard_from_its_fifth_second(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = Recipe { duration_ms: Some(20_000), ..light(&source) };

    let made = file_of(&prepared, &wanted).await;

    let [was, is] = [&source, &made].map(|file| first_heard(file));
    assert!((was - 5.0).abs() < NOT_NOTICED, "{was}");
    assert!((is - was).abs() < 0.002, "{is} rather than {was}");
}
