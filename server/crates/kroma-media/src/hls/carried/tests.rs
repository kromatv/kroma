use std::path::Path;
use std::time::Duration;

use super::super::delay::testing::dubbed;
use super::super::leading::testing::{carrying, key, shown};
use super::super::params::testing::{idr, init, pps, sample, sps};
use super::super::retime::testing::{AUDIO, VIDEO, decode_times, segment};
use super::super::session::testing::fake_session;
use super::*;

fn keyframe(nals: &[Vec<u8>]) -> Vec<u8> {
    carrying(0, &[key(1000, 0)], &[sample(nals)])
}

fn opening() -> Vec<u8> {
    keyframe(&[sps(1), pps(36), idr(1)])
}

fn leaning() -> Vec<u8> {
    keyframe(&[idr(2)])
}

fn session_in(dir: &Path) -> std::sync::Arc<Session> {
    std::fs::write(dir.join("init.mp4"), init(&[sps(1), pps(20)])).expect("write the init");
    std::fs::write(dir.join(seg_name(0)), opening()).expect("write the first segment");
    fake_session("it1:copy:0:a0", dir.to_path_buf(), Duration::ZERO, None)
}

fn first_picture(segment: &[u8]) -> Vec<u8> {
    shown(segment).remove(0).payload
}

#[tokio::test]
async fn a_keyframe_served_after_the_segment_that_sent_its_sets_carries_them() {
    let dir = kroma_testing::temp_dir("hls-carried");
    let session = session_in(dir.path());

    let served = session.served(leaning(), Some(1), None).await;

    assert_eq!(first_picture(&served), sample(&[pps(36), idr(2)]));
}

#[tokio::test]
async fn segments_served_in_order_carry_what_the_last_one_left() {
    let dir = kroma_testing::temp_dir("hls-carried-in-order");
    let session = session_in(dir.path());
    std::fs::remove_file(dir.path().join(seg_name(0))).expect("remove the first segment");

    session.served(opening(), Some(0), None).await;
    let served = session.served(leaning(), Some(1), None).await;

    assert_eq!(first_picture(&served), sample(&[pps(36), idr(2)]));
}

#[tokio::test]
async fn a_segment_far_past_anything_seen_starts_from_the_header() {
    let dir = kroma_testing::temp_dir("hls-carried-far");
    let session = session_in(dir.path());

    let served = session.served(leaning(), Some(LOOK_BACK + 1), None).await;

    assert_eq!(served, leaning());
}

#[tokio::test]
async fn a_session_with_no_init_serves_its_segments_as_they_came() {
    let dir = kroma_testing::temp_dir("hls-carried-no-init");
    let session = session_in(dir.path());
    std::fs::remove_file(dir.path().join("init.mp4")).expect("remove the init");

    let served = session.served(leaning(), Some(1), None).await;

    assert_eq!(served, leaning());
}

#[tokio::test]
async fn the_init_segment_is_served_as_it_came() {
    let dir = kroma_testing::temp_dir("hls-carried-init");
    let session = session_in(dir.path());

    let served = session.served(b"init".to_vec(), None, None).await;

    assert_eq!(served, b"init");
}

#[tokio::test]
async fn a_sound_track_that_starts_late_is_served_late_in_every_segment() {
    let dir = kroma_testing::temp_dir("hls-carried-delayed");
    let session = session_in(dir.path());
    std::fs::write(dir.path().join("init.mp4"), dubbed()).expect("write a dubbed init");

    let served = session
        .served(segment(&[(VIDEO, 0), (AUDIO, 0)]), Some(1), None)
        .await;

    assert_eq!(decode_times(&served), vec![(1, 0), (2, 47_424)]);
}

#[tokio::test]
async fn the_init_of_a_sound_track_that_starts_late_holds_no_empty_edit() {
    let dir = kroma_testing::temp_dir("hls-carried-undelayed-init");
    let session = session_in(dir.path());

    let served = session.served(dubbed(), None, None).await;

    assert_eq!(super::super::delay::Delays::read(&served).on(AUDIO.0), 0);
}

#[test]
fn a_segment_is_read_on_from_the_one_after_the_last_whose_sets_are_known() {
    let carried = Carried::default();
    carried.remember(5, Sets::default());

    let from = [5, 6, 9].map(|idx| carried.nearest(idx).0);

    assert_eq!(from, [5_u64.saturating_sub(LOOK_BACK), 6, 6]);
}
