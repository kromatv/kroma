use std::path::Path;

use super::super::reclaim::BUDGET_GRACE;
use super::super::session::testing::{keys, registry, seed, LIVE};
use super::super::{AudioMode, Asked, Rung, StreamMode, VideoMode};
use super::super::listing::Detail;
use super::*;
use crate::VideoEngine;

const TRANSCODE: &str = "itA:h264-1080-copy:0:a0";
const OTHER_TRANSCODE: &str = "itB:h264-720-aac:0:a0";
const LEFT_BEHIND: Duration = Duration::from_secs(SUPERSEDED_TRANSCODE_GRACE.as_secs() + 2);
const VIEWER: &str = "dev-1";
const ANOTHER_VIEWER: &str = "dev-2";

async fn registry_allowing(
    name: &str,
    transcodes: usize,
    sessions: &[(&str, Duration)],
) -> (Sessions, kroma_testing::TempDir) {
    let (mut s, dir) = registry(name, 8, sessions).await;
    s.transcode_cap = transcodes;
    (s, dir)
}

async fn supersede(s: &Sessions, key: &str) {
    s.inner.lock().await.get(key).expect("seeded").supersede();
}

async fn sweep(s: &Sessions) {
    let mut map = s.inner.lock().await;
    s.reclaim_superseded(&mut map).await;
}

async fn admits(s: &Sessions) -> bool {
    let mut map = s.inner.lock().await;
    s.admits_transcode(&mut map).await
}

async fn retires_then_admits(s: &Sessions, key: &str, opener: &str) -> bool {
    let mut map = s.inner.lock().await;
    s.reap_superseded(&mut map, key, Some(opener)).await;
    s.admits_transcode(&mut map).await
}

const FILMS: [&str; 2] = ["itA:copy:0:a0", "itB:copy:0:a0"];

async fn two_films_last_read(ago: [Duration; 2]) -> (Sessions, kroma_testing::TempDir) {
    let films = [(FILMS[0], ago[0]), (FILMS[1], ago[1])];
    registry("ahead", 4, &films).await
}

#[tokio::test]
async fn half_the_sessions_stay_free_for_whoever_presses_play() {
    let (s, _dir) = two_films_last_read([LIVE, LIVE]).await;

    assert!(!s.has_room_ahead().await);

    assert_eq!(keys(&s).await, FILMS);
}

#[tokio::test]
async fn a_film_that_was_left_takes_no_room_from_the_beginning_of_the_next() {
    let (s, _dir) = two_films_last_read([BUDGET_GRACE, LIVE]).await;

    assert!(s.has_room_ahead().await);

    assert_eq!(keys(&s).await, FILMS);
}

#[tokio::test]
async fn a_film_its_viewer_stopped_takes_no_room_from_the_beginning_of_the_next() {
    let (s, _dir) = two_films_last_read([LIVE, LIVE]).await;
    s.rest_item("itA").await;

    assert!(s.has_room_ahead().await);

    assert_eq!(keys(&s).await, FILMS);
}

#[tokio::test]
async fn the_oldest_beginning_nobody_played_gives_its_place_to_the_next() {
    let (s, _dir) = two_films_last_read([LIVE, LIVE * 2]).await;
    for key in FILMS {
        s.rest_until_played(key).await;
    }

    assert!(s.has_room_ahead().await);

    assert_eq!(keys(&s).await, [FILMS[0]]);
}

#[tokio::test]
async fn one_viewer_seeking_twice_is_admitted_each_time_and_leaves_one_decode() {
    let (s, _dir) = registry_allowing("admit-seeking", 1, &[]).await;
    seed(&s, "itA:h264-1080-copy:0:a0", LIVE, Some(VIEWER)).await;

    let first = retires_then_admits(&s, "itA:h264-1080-copy:2700:a0", VIEWER).await;
    seed(&s, "itA:h264-1080-copy:2700:a0", LIVE, Some(VIEWER)).await;
    let second = retires_then_admits(&s, "itA:h264-1080-copy:2808:a0", VIEWER).await;
    seed(&s, "itA:h264-1080-copy:2808:a0", LIVE, Some(VIEWER)).await;

    assert!(first && second);
    assert_eq!(keys(&s).await, ["itA:h264-1080-copy:2808:a0"]);
}

#[tokio::test]
async fn a_sibling_another_viewer_opened_holds_its_slot_at_the_ceiling() {
    let (s, _dir) = registry_allowing("admit-sibling", 1, &[]).await;
    seed(&s, "itA:h264-1080-copy:0:a0", LIVE, Some(ANOTHER_VIEWER)).await;

    let admitted = retires_then_admits(&s, "itA:h264-1080-copy:2700:a0", VIEWER).await;

    assert!(!admitted);
    assert_eq!(keys(&s).await, ["itA:h264-1080-copy:0:a0"]);
}

#[tokio::test]
async fn a_caller_that_presented_no_credential_takes_nobody_elses_stream() {
    let (s, _dir) = registry_allowing("admit-anon", 8, &[]).await;
    seed(&s, "itA:h264-1080-copy:0:a0", LIVE, None).await;
    let mut map = s.inner.lock().await;

    s.reap_superseded(&mut map, "itA:h264-1080-copy:2700:a0", None)
        .await;

    assert_eq!(map.len(), 1);
}

#[tokio::test(start_paused = true)]
async fn the_sweep_a_seek_asks_for_lands_without_waiting_for_the_reaper() {
    let (s, _dir) = registry_allowing("admit-later", 2, &[(TRANSCODE, LEFT_BEHIND)]).await;
    supersede(&s, TRANSCODE).await;
    let s = Arc::new(s);

    s.reclaim_superseded_later();
    tokio::time::sleep(SUPERSEDED_TRANSCODE_GRACE * 2).await;

    assert!(keys(&s).await.is_empty());
}

#[tokio::test]
async fn a_host_with_no_slot_left_refuses_a_master_before_it_spawns_anything() {
    let (mut s, dir) = registry("admit-refused", 8, &[(TRANSCODE, LIVE)]).await;
    s.transcode_cap = 1;
    let s = Arc::new(s);
    let input = dir.path().join("never-opened.mkv");
    let asked = Asked {
        item_id: "itA",
        input: input.to_str().expect("a path"),
        opener: Some(VIEWER),
        audio: 0,
        mode: StreamMode::new(VideoMode::H264At(Rung::P1080), AudioMode::Copy),
        anchor: 2700,
        source: None,
        engine: VideoEngine::Ffmpeg,
        speech: None,
    };

    let answer = s.master(&asked, Detail::Pieces).await;

    assert_eq!(answer.err(), Some(Refusal::Busy));
    let left = s.inner.lock().await[TRANSCODE].clone();
    assert!(left.is_superseded_transcode(), "it goes once its reader does");
}

#[tokio::test]
async fn a_re_encode_the_viewer_seeked_away_from_is_taken_back_a_grace_later() {
    let (s, _dir) = registry_allowing("admit-left", 2, &[(TRANSCODE, LEFT_BEHIND)]).await;
    supersede(&s, TRANSCODE).await;

    sweep(&s).await;

    assert!(keys(&s).await.is_empty());
}

#[tokio::test]
async fn a_superseded_re_encode_someone_is_still_reading_is_left_alone() {
    let (s, _dir) = registry_allowing("admit-read", 2, &[(TRANSCODE, LIVE)]).await;
    supersede(&s, TRANSCODE).await;

    sweep(&s).await;

    assert_eq!(keys(&s).await, [TRANSCODE]);
}

#[tokio::test]
async fn a_superseded_stream_copy_keeps_the_longer_grace_this_sweep_never_shortens() {
    let (s, _dir) = registry_allowing("admit-copy", 2, &[("itA:copy:0:a0", LEFT_BEHIND)]).await;
    supersede(&s, "itA:copy:0:a0").await;

    sweep(&s).await;

    assert_eq!(keys(&s).await, ["itA:copy:0:a0"]);
}

#[tokio::test]
async fn a_host_whose_slots_are_all_being_watched_admits_no_further_re_encode() {
    let (s, _dir) = registry_allowing(
        "admit-full",
        2,
        &[(TRANSCODE, LIVE), (OTHER_TRANSCODE, LIVE)],
    )
    .await;

    let admitted = admits(&s).await;

    assert!(!admitted);
    assert_eq!(keys(&s).await.len(), 2, "neither viewer was interrupted");
}

#[tokio::test]
async fn a_slot_held_by_a_re_encode_the_viewer_left_is_freed_for_the_one_they_asked_for() {
    let (s, _dir) = registry_allowing(
        "admit-seek",
        2,
        &[(TRANSCODE, LEFT_BEHIND), (OTHER_TRANSCODE, LIVE)],
    )
    .await;
    supersede(&s, TRANSCODE).await;

    let admitted = admits(&s).await;

    assert!(admitted);
    assert_eq!(keys(&s).await, [OTHER_TRANSCODE]);
}

#[tokio::test]
async fn a_stream_copy_never_counts_against_the_re_encode_ceiling() {
    let (s, _dir) = registry_allowing(
        "admit-copies",
        1,
        &[("itA:copy:0:a0", LIVE), ("itB:aac:0:a0", LIVE)],
    )
    .await;

    assert!(admits(&s).await);
}

#[test]
fn the_ceiling_leaves_a_box_at_least_one_re_encode_and_never_more_than_four() {
    let ceilings = [1, 2, 4, 6, 8, 32].map(half_of);

    assert_eq!(ceilings, [1, 1, 2, 3, 4, 4]);
}

#[tokio::test]
async fn a_host_told_to_serve_nobody_still_serves_one() {
    let (s, _dir) = registry("admit-none", 0, &[]).await;

    assert_eq!(s.cap, 1);
}

fn copy_of<'a>(item_id: &'a str, input: &'a Path, anchor: u64) -> Asked<'a> {
    Asked {
        item_id,
        input: input.to_str().expect("a path"),
        opener: Some(VIEWER),
        audio: 0,
        mode: StreamMode::new(VideoMode::Copy, AudioMode::Copy),
        anchor,
        source: Some((320, 180)),
        engine: VideoEngine::Ffmpeg,
        speech: None,
    }
}

#[tokio::test]
async fn a_new_title_at_a_full_session_cap_is_refused_before_it_spawns_anything() {
    let (s, dir) = registry("cap-refused", 1, &[("itA:copy:0:a0", LIVE)]).await;
    let s = Arc::new(s);
    let input = dir.path().join("never-opened.mkv");

    let answer = s.master(&copy_of("itB", &input, 0), Detail::Pieces).await;

    assert_eq!(answer.err(), Some(Refusal::Busy));
    assert_eq!(keys(&s).await, ["itA:copy:0:a0"]);
}

#[tokio::test]
async fn a_stream_copy_is_never_refused_for_the_re_encodes_there_are() {
    let (s, dir) = registry_allowing("copy-beside", 1, &[(TRANSCODE, LIVE)]).await;
    let s = Arc::new(s);
    let input = dir.path().join("never-opened.mkv");
    let re_encoded = Asked {
        mode: StreamMode::new(VideoMode::H264, AudioMode::Copy),
        ..copy_of("itB", &input, 0)
    };

    let copied = s.master(&copy_of("itB", &input, 0), Detail::Pieces).await;
    let re_encoded = s.master(&re_encoded, Detail::Pieces).await;

    assert_eq!(copied.err(), Some(Refusal::Unavailable));
    assert_eq!(re_encoded.err(), Some(Refusal::Busy));
}

#[tokio::test]
async fn a_seek_at_a_full_session_cap_takes_the_place_of_the_viewers_own_anchor() {
    let (s, dir) = registry("cap-seek", 1, &[]).await;
    seed(&s, "itA:copy:0:a0", LIVE, Some(VIEWER)).await;
    let s = Arc::new(s);
    let input = kroma_testing::clip(dir.path());

    let answer = s.master(&copy_of("itA", &input, 3), Detail::Pieces).await;

    assert!(answer.is_ok());
    assert_eq!(keys(&s).await, ["itA:copy:3:a0"]);
}
