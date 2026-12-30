use std::process::Command;

use axum::http::StatusCode;
use kroma_media::input;
use kroma_testing::temp_dir;

use super::{asked, child, master};
use crate::api::test_support::{seed_playable_item, test_app};

fn film_without_sound() -> Vec<u8> {
    let dir = temp_dir("it-hls-silent");
    let film = dir.path().join("silent.mp4");
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin"])
        .args(input::file(kroma_testing::clip(dir.path())))
        .args(["-an", "-c:v", "copy"])
        .arg(&film)
        .status()
        .expect("run ffmpeg");
    assert!(made.success(), "ffmpeg could not write {}", film.display());
    std::fs::read(film).expect("read the film")
}

#[tokio::test]
async fn a_film_without_sound_is_played_in_every_mode() {
    let t = test_app();
    let id = seed_playable_item(&t.state, "Silent", &film_without_sound());

    for mode in ["copy", "aac", "aac-night"] {
        let (opened, _, _) = asked(&t, &master(&id, mode, "")).await;
        let (given, _, piece) = asked(&t, &child(&id, mode, "seg_00000.m4s")).await;

        assert_eq!((opened, given), (StatusCode::OK, StatusCode::OK), "{mode}");
        assert!(!piece.is_empty(), "{mode}");
    }
}
