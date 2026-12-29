use std::time::Duration;

use super::super::hwaccel::devices::SOFTWARE;
use super::super::hwaccel::Pipeline;
use super::super::pace::Pace;
use super::super::software::Effort;
use super::super::{AudioMode, StreamMode, VideoMode};
use super::*;

const COPIED: StreamMode = StreamMode::new(VideoMode::Copy, AudioMode::Copy);

fn remux(input: &Path, start_secs: f64) -> Remux<'_> {
    Remux {
        input,
        audio: 0,
        mode: COPIED,
        speech: None,
        start_secs,
        pace: Pace::Steady,
        pipeline: Pipeline {
            accel: SOFTWARE,
            effort: Effort::Quality,
        },
        prelude: false,
    }
}

async fn gone(path: &Path) -> bool {
    for _ in 0..100 {
        if !path.exists() {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    false
}

#[tokio::test]
async fn a_remux_the_probe_agrees_with_is_taken_up_where_it_writes() {
    let root = kroma_testing::temp_dir("hls-early-kept");
    let input = kroma_testing::clip(root.path());
    let early = Early::start(&remux(&input, 2.0), &root.path().join("session")).await;

    let (child, dir) = early.and_then(|early| early.from(2.0)).expect("the remux");

    assert!(child.id().is_some());
    assert!(dir.join("ffmpeg.log").exists());
    assert_ne!(dir, root.path().join("session"));
}

#[tokio::test]
async fn a_remux_the_probe_wants_from_elsewhere_goes_with_its_files() {
    let root = kroma_testing::temp_dir("hls-early-elsewhere");
    let input = kroma_testing::clip(root.path());
    let early = Early::start(&remux(&input, 2.0), &root.path().join("session")).await;
    let early = early.expect("a remux started ahead of the probe");
    let dir = early.dir.0.clone();

    assert!(early.from(3.0).is_none());

    assert!(gone(&dir).await);
}

#[tokio::test]
async fn the_top_of_a_film_waits_for_no_probe_so_nothing_starts_early() {
    let root = kroma_testing::temp_dir("hls-early-top");
    let input = kroma_testing::clip(root.path());

    let early = Early::start(&remux(&input, 0.0), &root.path().join("session")).await;

    assert!(early.is_none());
}

#[tokio::test]
async fn a_picture_that_is_re_encoded_is_not_started_on_a_guess() {
    let root = kroma_testing::temp_dir("hls-early-encoded");
    let input = kroma_testing::clip(root.path());
    let encoded = Remux {
        mode: StreamMode::new(VideoMode::H264, AudioMode::Copy),
        ..remux(&input, 2.0)
    };

    let early = Early::start(&encoded, &root.path().join("session")).await;

    assert!(early.is_none());
}
