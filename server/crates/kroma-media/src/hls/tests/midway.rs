//! A film this process reads, taken up away from its beginning.

use super::super::retime::shift;
use super::*;

const PICTURE: u32 = 1;
const TICKS: f64 = 1000.0;
const A_TICK: f64 = 0.0015;

fn here(input: &Path, anchor: u64) -> Asked<'_> {
    Asked { engine: VideoEngine::Kv1, ..asked(input, anchor) }
}

async fn opened(engine: &HlsEngine, asked: Asked<'_>) -> (String, f64) {
    engine.master(asked).await.expect("a playlist out of a film read here")
}

// When the earliest of its tracks begins, and when its first picture is shown.
async fn clock(engine: &HlsEngine, anchor: u64, name: &str) -> (f64, f64) {
    let (init, _) = engine.file("it1", COPY, anchor, 0, "init.mp4").await.expect("an init");
    let (bytes, _) = engine.file("it1", COPY, anchor, 0, name).await.expect(name);
    let begins = shift(&init, &bytes).expect("a clock").seconds();
    let decoded = decode_times(&bytes).into_iter().find(|(track, _)| *track == PICTURE);
    let (_, decoded) = decoded.expect("pictures");
    let seen = decoded as i64 + shown(&bytes)[0].presented;
    (begins, seen as f64 / TICKS)
}

#[tokio::test]
async fn a_player_that_takes_a_film_up_midway_finds_it_where_its_clock_begins() {
    let dir = kroma_testing::temp_dir("hls-midway");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());

    let (_, start) = engine.parts(here(&input, 7)).await.expect("a playlist");

    for name in ["prelude_00000.m4s", "seg_00000.m4s", "seg_00000.0of2.m4s"] {
        let (begins, seen) = clock(&engine, 7, name).await;
        assert!(begins < A_TICK, "{name} begins at {begins}");
        assert!((start + seen - 6.0).abs() < A_TICK, "{name}: {start} and {seen}");
    }
}

#[tokio::test]
async fn the_pieces_of_a_film_taken_up_midway_follow_each_other_on_its_clock() {
    let dir = kroma_testing::temp_dir("hls-midway-on");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());

    let (_, start) = opened(&engine, here(&input, 7)).await;

    for (name, second) in [("seg_00001.m4s", 8.0), ("seg_00006.m4s", 18.0)] {
        let (_, seen) = clock(&engine, 7, name).await;
        assert!((start + seen - second).abs() < A_TICK, "{name}: {start} and {seen}");
    }
}

#[tokio::test]
async fn a_film_taken_up_midway_answers_for_what_comes_after() {
    let dir = kroma_testing::temp_dir("hls-midway-again");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());
    opened(&engine, here(&input, 7)).await;

    let (playlist, start) = opened(&engine, here(&input, 13)).await;

    let first = playlist.lines().find(|line| line.ends_with(".m4s"));
    let (begins, seen) = clock(&engine, 13, "seg_00003.m4s").await;
    assert_eq!(engine.live().await.len(), 1);
    assert_eq!(first, Some("seg_00003.m4s"));
    assert!(begins < A_TICK, "{begins}");
    assert!((start + seen - 12.0).abs() < A_TICK, "{start} and {seen}");
}

#[tokio::test]
async fn a_piece_of_a_film_taken_up_midway_is_said_to_begin_with_its_first_picture() {
    let dir = kroma_testing::temp_dir("hls-midway-told");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());
    opened(&engine, here(&input, 7)).await;

    let second = engine.starts_at("it1", (COPY, 7, 0), "seg_00001.m4s").await;

    assert_eq!(second, Some(8.0));
}
