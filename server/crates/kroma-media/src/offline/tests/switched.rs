use std::path::{Path, PathBuf};
use std::process::Command;

use super::sent::{DOLBY, film};
use super::*;

const LINES: [&str; 2] = ["-c:s", "srt"];

/// The film of the tests, with a line of subtitles in it.
fn with_lines(dir: &Path) -> PathBuf {
    film(dir, "film.mkv", &[&DOLBY[..], &["-map", "2"], &LINES].concat())
}

/// What ffmpeg writes with the arguments a download had before there was KV1.
fn by_hand(dir: &Path, source: &Path) -> Vec<u8> {
    let path = dir.join("by-hand.mp4");
    let ran = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin"])
        .args(input::file(source))
        .args(["-map", "0:v:0", "-c:v", "copy", "-map", "0:a:0", "-c:a:0", "aac"])
        .args(["-aac_coder:a:0", "fast", "-ac:a:0", "2", "-b:a:0", "192k", "-map", "0:s:0?"])
        .args(["-c:s", "mov_text", "-disposition:s", "0", "-time_base:s", "1:240000", "-dn"])
        .args(["-map_chapters", "-1", "-movflags", "frag_keyframe+default_base_moof", "-f", "mp4"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(ran.success());
    std::fs::read(path).unwrap()
}

fn wanted(source: &Path, dir: &Path, engine: VideoEngine) -> Recipe {
    let line = Subtitle::Stream { index: 0, language: None, webvtt: dir.join("0.vtt") };
    Recipe {
        subtitles: vec![line],
        engine,
        ..recipe(source, Video::Copy { hevc: false })
    }
}

#[tokio::test]
async fn a_download_is_the_one_of_before_byte_for_byte_with_kv1_off() {
    let dir = kroma_testing::temp_dir("offline-switched-off");
    let source = with_lines(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));

    let made = file_of(&prepared, &wanted(&source, dir.path(), VideoEngine::Ffmpeg)).await;

    assert!(std::fs::read(made).unwrap() == by_hand(dir.path(), &source));
    assert!(!dir.path().join("0.vtt").exists());
}

#[tokio::test]
async fn a_film_cut_in_half_is_downloaded_as_ffmpeg_makes_it_with_kv1_on() {
    let dir = kroma_testing::temp_dir("offline-switched-cut");
    let source = with_lines(dir.path());
    let whole = std::fs::metadata(&source).unwrap().len();
    std::fs::File::options().write(true).open(&source).unwrap().set_len(whole / 2).unwrap();
    let prepared = Prepared::open(dir.path().join("offline"));

    let made = file_of(&prepared, &wanted(&source, dir.path(), VideoEngine::Kv1)).await;

    assert!(std::fs::read(made).unwrap() == by_hand(dir.path(), &source));
}

#[tokio::test]
async fn the_same_download_is_sent_by_kv1_to_one_and_kept_in_a_file_for_another() {
    let dir = kroma_testing::temp_dir("offline-switched-both");
    let source = with_lines(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let ours = wanted(&source, dir.path(), VideoEngine::Kv1);
    let theirs = wanted(&source, dir.path(), VideoEngine::Ffmpeg);

    settled(&prepared, &ours).await;
    let sent = prepared.ready(ours.clone()).await.expect("a download");
    file_of(&prepared, &theirs).await;

    assert!(matches!(sent.kept, Kept::Nowhere(..)));
}
