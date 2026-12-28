use std::path::{Path, PathBuf};

use super::{clip, recipe, settled, Prepared, Readiness, Recipe, Subtitle, Video};
use crate::input;

fn lines_start_at(file: &Path) -> Vec<f64> {
    let out = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", "s:0"])
        .args(["-show_entries", "packet=pts_time,size", "-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(|line| line.split_once(','))
        .filter(|(_, size)| size.trim_end_matches(',') != "2")
        .map(|(at, _)| at.parse().unwrap())
        .collect()
}

fn sixty_pictures_a_second(dir: &Path) -> PathBuf {
    let path = dir.join("sixty.mp4");
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated(
            "testsrc=size=64x48:rate=60000/1001:duration=8",
        ))
        .args(input::generated("sine=frequency=440:duration=8"))
        .args(["-c:v", "libx264", "-g", "60", "-c:a", "aac"])
        .args(["-video_track_timescale", "120000"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    path
}

async fn starts_in_a_download_of(film: fn(&Path) -> PathBuf, cues: &str) -> Vec<f64> {
    let dir = kroma_testing::temp_dir("offline-line-starts");
    let source = film(dir.path());
    let vtt = dir.path().join("lines.vtt");
    std::fs::write(&vtt, format!("WEBVTT\n\n{cues}")).unwrap();
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = Recipe {
        subtitles: vec![Subtitle::File {
            path: vtt,
            language: None,
        }],
        ..recipe(&source, Video::Copy { hevc: false })
    };

    let _ = prepared.prepare(wanted.clone(), 0).await;
    let settled = settled(&prepared, &wanted).await;

    let Readiness::Ready { path, .. } = settled else {
        panic!("not made: {settled:?}");
    };
    lines_start_at(&path)
}

fn assert_apart(starts: &[f64], expected: &[f64]) {
    let apart: Vec<f64> = starts.windows(2).map(|pair| pair[1] - pair[0]).collect();
    assert_eq!(apart.len(), expected.len(), "{starts:?}");
    let close = apart
        .iter()
        .zip(expected)
        .all(|(a, b)| (a - b).abs() < 0.01);
    assert!(close, "{starts:?}");
}

#[tokio::test]
async fn lines_said_one_after_another_all_keep_their_moment() {
    let starts = starts_in_a_download_of(
        sixty_pictures_a_second,
        "00:00.500 --> 00:01.500\nOne\n\n00:02.000 --> 00:03.000\nTwo\n\n\
         00:03.200 --> 00:04.500\nThree\n\n00:04.500 --> 00:05.500\nFour\n\n\
         00:06.500 --> 00:07.500\nFive\n",
    )
    .await;

    assert_apart(&starts, &[1.5, 1.2, 1.3, 2.0]);
}

#[tokio::test]
async fn a_line_said_over_another_keeps_its_moment() {
    let starts = starts_in_a_download_of(
        clip,
        "00:00.200 --> 00:01.800\nA sign\n\n00:00.600 --> 00:01.000\nA voice\n",
    )
    .await;

    assert_apart(&starts, &[0.4]);
}

#[tokio::test]
async fn a_line_keeps_its_moment_after_more_than_half_an_hour_without_one() {
    let starts = starts_in_a_download_of(
        clip,
        "00:05.000 --> 00:07.000\nEarly\n\n39:50.000 --> 39:52.000\nLate\n",
    )
    .await;

    assert_apart(&starts, &[2_385.0]);
}
