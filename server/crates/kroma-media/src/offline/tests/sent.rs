use std::path::{Path, PathBuf};
use std::process::Command;

use axum::body::to_bytes;
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};

use super::*;
use crate::Unmetered;

pub(in crate::offline) const DOLBY: [&str; 6] = ["-c:v", "libx264", "-g", "25", "-c:a", "eac3"];

pub(in crate::offline) fn film(dir: &Path, name: &str, made: &[&str]) -> PathBuf {
    let path = dir.join(name);
    let srt = dir.join("lines.srt");
    std::fs::write(&srt, "1\n00:00:02,000 --> 00:00:03,500\nBonjour\n").unwrap();
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated("testsrc=size=64x48:rate=25:duration=20"))
        .args(input::generated("sine=frequency=440:duration=20"))
        .args(input::file(&srt))
        .args(["-map", "0", "-map", "1"])
        .args(made)
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    path
}

pub(in crate::offline) fn keeping(input: &Path, sound: Sound) -> Recipe {
    Recipe {
        audio: Audio::Tracks(vec![(0, sound)]),
        engine: VideoEngine::Kv1,
        ..recipe(input, Video::Copy { hevc: false })
    }
}

async fn sent(
    prepared: &Prepared,
    wanted: &Recipe,
    asked: &[(header::HeaderName, &str)],
) -> (StatusCode, HeaderMap, Result<Vec<u8>, axum::Error>) {
    let asked = asked.iter().map(|(name, value)| (name.clone(), HeaderValue::from_str(value).unwrap()));
    let made = prepared.ready(wanted.clone()).await.expect("a download");
    let answer = made.stream(&asked.collect(), Unmetered).await;
    let (head, body) = answer.into_parts();
    let body = to_bytes(body, usize::MAX).await.map(|bytes| bytes.to_vec());
    (head.status, head.headers, body)
}

fn bytes_of(told: &Readiness) -> u64 {
    let Readiness::Ready { bytes } = told else {
        panic!("not ready: {told:?}");
    };
    *bytes
}

fn sizes(file: &Path, stream: &str) -> Vec<String> {
    let out = Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", stream])
        .args(["-show_entries", "packet=pts_time,size", "-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&out.stdout).lines().map(str::to_owned).collect()
}

#[tokio::test]
async fn a_film_that_says_what_it_holds_is_ready_at_once_and_written_nowhere() {
    let dir = kroma_testing::temp_dir("offline-sent-at-once");
    let source = film(dir.path(), "film.mp4", &DOLBY);
    let root = dir.path().join("offline");
    let prepared = Prepared::open(root.clone());
    let wanted = keeping(&source, Sound::Copied);

    let told = prepared.prepare(wanted.clone(), 1).await;
    let written = files_in(&root);
    let (status, headers, body) = sent(&prepared, &wanted, &[]).await;

    let body = body.unwrap();
    assert!(written.is_empty(), "{written:?}");
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_LENGTH], bytes_of(&told).to_string().as_str());
    assert_eq!(body.len() as u64, bytes_of(&told));
    let kept = dir.path().join("kept.mp4");
    std::fs::write(&kept, body).unwrap();
    assert_eq!(sizes(&kept, "v"), sizes(&source, "v"));
    assert_eq!(sizes(&kept, "a").len(), sizes(&source, "a").len());
}

#[tokio::test]
async fn a_transfer_that_broke_goes_on_from_any_byte_after_the_server_was_started_again() {
    let dir = kroma_testing::temp_dir("offline-sent-again");
    let source = film(dir.path(), "film.mp4", &DOLBY);
    let root = dir.path().join("offline");
    let wanted = keeping(&source, Sound::Stereo);
    let (_, headers, whole) = sent(&Prepared::open(root.clone()), &wanted, &[]).await;
    let whole = whole.unwrap();
    let held = headers[header::ETAG].to_str().unwrap();

    for from in [1, whole.len() / 2, whole.len() - 1] {
        let asked = [(header::RANGE, &*format!("bytes={from}-")), (header::IF_RANGE, held)];
        let (status, _, rest) = sent(&Prepared::open(root.clone()), &wanted, &asked).await;

        assert_eq!(status, StatusCode::PARTIAL_CONTENT);
        assert!(rest.unwrap() == whole[from..], "from {from}");
    }
    let asked = [(header::RANGE, "bytes=100-199")];
    assert!(sent(&Prepared::open(root.clone()), &wanted, &asked).await.2.unwrap() == whole[100..200]);
}

#[tokio::test]
async fn a_film_that_says_nothing_is_gone_through_once_with_its_lines_read_out() {
    let dir = kroma_testing::temp_dir("offline-sent-counted");
    let lines = [&DOLBY[..], &["-map", "2", "-c:s", "srt"]].concat();
    let source = film(dir.path(), "film.mkv", &lines);
    let root = dir.path().join("offline");
    let prepared = Prepared::open(root.clone());
    let read_out = Subtitle::Stream {
        index: 0,
        language: Some("fr".to_owned()),
        webvtt: dir.path().join("subs/lines.vtt"),
    };
    let wanted = Recipe { subtitles: vec![read_out], ..keeping(&source, Sound::Copied) };

    let first = prepared.prepare(wanted.clone(), 0).await;
    let told = settled(&prepared, &wanted).await;
    let again = Prepared::open(root.clone()).prepare(wanted.clone(), 0).await;
    let body = sent(&prepared, &wanted, &[]).await.2.unwrap();

    assert!(matches!(first, Readiness::Preparing { follow: false, .. }), "{first:?}");
    assert_eq!(told, again);
    assert_eq!(bytes_of(&told), body.len() as u64);
    let kept = dir.path().join("kept.mp4");
    std::fs::write(&kept, body).unwrap();
    assert_eq!(subtitle_tracks(&kept), ["mov_text,fre"]);
    let shown = sizes(&kept, "s").into_iter().find_map(|line| Some(line.strip_suffix(",9")?.to_owned()));
    let begins: f64 = shown.expect("the line").parse().unwrap();
    assert!((begins - 2.0).abs() < 0.01, "{begins}");
}

#[tokio::test]
async fn a_film_that_says_what_it_holds_is_ready_once_its_lines_are_read_out() {
    let dir = kroma_testing::temp_dir("offline-sent-read-out");
    let lines = [&DOLBY[..], &["-map", "2", "-c:s", "mov_text"]].concat();
    let source = film(dir.path(), "film.mp4", &lines);
    let prepared = Prepared::open(dir.path().join("offline"));
    let webvtt = dir.path().join("0.vtt");
    let line = Subtitle::Stream { index: 0, language: None, webvtt: webvtt.clone() };
    let wanted = Recipe { subtitles: vec![line], ..keeping(&source, Sound::Copied) };

    let first = prepared.prepare(wanted.clone(), 0).await;
    let told = settled(&prepared, &wanted).await;

    assert!(matches!(first, Readiness::Preparing { .. }), "{first:?}");
    assert!(webvtt.exists());
    let body = sent(&prepared, &wanted, &[]).await.2.unwrap();
    assert_eq!(bytes_of(&told), body.len() as u64);
}

#[tokio::test]
async fn a_film_this_process_cannot_read_is_made_into_a_file_as_before() {
    let dir = kroma_testing::temp_dir("offline-sent-left");
    let source = film(dir.path(), "film.mkv", &["-c:v", "libx264", "-c:a", "aac", "-ar", "32000"]);
    let root = dir.path().join("offline");
    let prepared = Prepared::open(root.clone());
    let wanted = keeping(&source, Sound::Stereo);

    let path = file_of(&prepared, &wanted).await;

    assert_eq!(files_in(&root), [path.file_name().unwrap().to_str().unwrap()]);
}

#[tokio::test]
async fn a_film_whose_lines_cannot_be_read_out_is_made_into_a_file() {
    let dir = kroma_testing::temp_dir("offline-sent-lines");
    let source = film(dir.path(), "film.mp4", &DOLBY);
    let prepared = Prepared::open(dir.path().join("offline"));
    let missing = Subtitle::Stream { index: 7, language: None, webvtt: dir.path().join("7.vtt") };
    let wanted = Recipe { subtitles: vec![missing], ..keeping(&source, Sound::Copied) };

    let path = file_of(&prepared, &wanted).await;

    assert!(subtitle_tracks(&path).is_empty());
}

/// `made` again, at `to`, whose picture is said to weigh a twentieth less than it does.
fn say_less(made: &Path, to: &Path) {
    let sum = |stream| {
        let sizes = sizes(made, stream);
        let bytes = sizes.iter().filter_map(|line| line.split(',').nth(1)?.parse::<u64>().ok());
        (sizes.len(), bytes.sum::<u64>())
    };
    let (pictures, sounds) = (sum("v"), sum("a"));
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-v", "error", "-nostdin", "-y"]).args(input::file(made));
    cmd.args(["-c", "copy"]);
    for (stream, (count, bytes)) in [("v", (pictures.0, pictures.1 * 19 / 20)), ("a", sounds)] {
        cmd.arg(format!("-metadata:s:{stream}")).arg(format!("NUMBER_OF_FRAMES={count}"));
        cmd.arg(format!("-metadata:s:{stream}")).arg(format!("NUMBER_OF_BYTES={bytes}"));
    }
    assert!(cmd.arg(to).status().unwrap().success());
}

pub(super) fn cut_in_half(film: &Path) {
    let file = std::fs::File::options().write(true).open(film).unwrap();
    let whole = file.metadata().unwrap().len();
    file.set_len(whole / 2).unwrap();
}

#[tokio::test]
async fn a_film_that_holds_more_than_it_says_breaks_once_and_is_told_anew() {
    let dir = kroma_testing::temp_dir("offline-sent-more");
    let large = [&DOLBY[..], &["-s", "640x360", "-crf", "1"]].concat();
    let made = film(dir.path(), "film.mkv", &large);
    let source = dir.path().join("lies.mkv");
    say_less(&made, &source);
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = keeping(&source, Sound::Copied);

    let first = sent(&prepared, &wanted, &[]).await;
    let second = sent(&prepared, &wanted, &[]).await;

    assert!(first.2.is_err());
    assert_ne!(first.1[header::ETAG], second.1[header::ETAG]);
    let body = second.2.unwrap();
    assert_eq!(second.1[header::CONTENT_LENGTH], body.len().to_string().as_str());
}

#[tokio::test]
async fn a_film_with_no_index_is_gone_through_and_sent() {
    let dir = kroma_testing::temp_dir("offline-sent-unindexed");
    let source = crate::test_support::unindexed(&film(dir.path(), "film.mkv", &DOLBY));
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = keeping(&source, Sound::Copied);

    let told = settled(&prepared, &wanted).await;
    let (_, _, body) = sent(&prepared, &wanted, &[]).await;

    let body = body.unwrap();
    let given = dir.path().join("given.mp4");
    std::fs::write(&given, &body).unwrap();
    assert_eq!(bytes_of(&told), body.len() as u64);
    assert_eq!(sizes(&given, "v:0").len(), sizes(&source, "v:0").len());
    assert_eq!(files_in(&dir.path().join("offline")).len(), 1);
}

#[tokio::test]
async fn a_film_that_cannot_be_read_to_its_end_is_left_to_ffmpeg() {
    let dir = kroma_testing::temp_dir("offline-sent-cut");
    let source = film(dir.path(), "film.mp4", &DOLBY);
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = keeping(&source, Sound::Copied);
    let key = shelf::key(&wanted).unwrap();
    let made = prepared.ready(wanted.clone()).await.expect("a download");
    cut_in_half(&source);

    let body = made.stream(&HeaderMap::new(), Unmetered).await.into_body();
    let body = to_bytes(body, usize::MAX).await;

    assert!(body.is_err());
    assert!(matches!(prepared.0.here.standing(&key, &wanted), here::Standing::Left));
}

#[tokio::test]
async fn a_download_its_phone_has_leaves_no_note_behind() {
    let dir = kroma_testing::temp_dir("offline-sent-discarded");
    let source = film(dir.path(), "film.mp4", &DOLBY);
    let root = dir.path().join("offline");
    let prepared = Prepared::open(root.clone());
    let wanted = keeping(&source, Sound::Copied);
    let _ = sent(&prepared, &wanted, &[]).await;
    let noted = files_in(&root).len();

    prepared.discard(wanted).await;

    assert_eq!(noted, 1);
    assert!(files_in(&root).is_empty());
}
