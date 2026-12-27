use std::path::Path;

use super::{clip, recipe, settled, Prepared, Readiness, Recipe, Subtitle, Video};
use crate::input;

const TWO_LINES: &str =
    "WEBVTT\n\n00:05.000 --> 00:07.000\nEarly\n\n39:50.000 --> 39:52.000\nLate\n";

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

#[tokio::test]
async fn a_line_keeps_its_moment_after_more_than_half_an_hour_without_one() {
    let dir = kroma_testing::temp_dir("offline-silence");
    let source = clip(dir.path());
    let vtt = dir.path().join("forced.vtt");
    std::fs::write(&vtt, TWO_LINES).unwrap();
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
    let starts = lines_start_at(&path);
    assert_eq!(starts.len(), 2, "{starts:?}");
    let apart = starts[1] - starts[0];
    assert!((apart - 2_385.0).abs() < 0.01, "{starts:?}");
}
