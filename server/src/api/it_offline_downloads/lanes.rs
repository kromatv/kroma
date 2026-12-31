use axum::body::{to_bytes, Body, Bytes};
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode, Version};
use kroma_testing::alone;
use tower::ServiceExt;

use super::{followable, let_that_ffmpeg_end, playable, prepared, with_an_ffmpeg_that_waits};
use crate::api::test_support::{
    demo_item_id, demo_library_ids, grant_libraries, opened, seed_playable_item, test_app, TestApp,
    NEIGHBOUR,
};
use crate::model::flags::{Audience, Flag};
use crate::services::flags;

const STRIPE: usize = 64 << 10;

fn cut_for_everyone() -> TestApp {
    let t = test_app();
    flags::choose(&t.state, Flag::ParallelDownloads, &Audience::Everyone);
    t
}

fn lane_of(item: &str, lane: usize) -> String {
    let cut = format!("lane={lane}&lanes=3&stripe={STRIPE}");
    format!("/api/items/{item}/download/lane?video=h264&{cut}")
}

async fn bytes_of(t: &TestApp, uri: &str) -> Bytes {
    let answer = opened(&t.app, uri, Some(&t.token), &[]).await;
    assert_eq!(answer.status(), StatusCode::OK);
    to_bytes(answer.into_body(), usize::MAX).await.unwrap()
}

fn joined(lanes: &[Bytes]) -> Vec<u8> {
    let turns = lanes[0].len().div_ceil(STRIPE);
    let blocks = (0..turns).flat_map(|turn| lanes.iter().filter_map(move |lane| lane.chunks(STRIPE).nth(turn)));
    blocks.flatten().copied().collect()
}

#[tokio::test]
async fn the_lanes_of_a_prepared_download_carry_all_of_it_and_go_on_from_where_they_broke() {
    let t = cut_for_everyone();
    let item = playable(&t).await;
    prepared(&t, &item).await;

    let whole = bytes_of(&t, &format!("/api/items/{item}/download?video=h264")).await;
    let lanes = [
        bytes_of(&t, &lane_of(&item, 0)).await,
        bytes_of(&t, &lane_of(&item, 1)).await,
        bytes_of(&t, &lane_of(&item, 2)).await,
    ];
    let first = opened(&t.app, &lane_of(&item, 0), Some(&t.token), &[]).await;
    let etag = first.headers()["etag"].to_str().unwrap();
    let held = [("range", "bytes=10-"), ("if-range", etag)];
    let rest = opened(&t.app, &lane_of(&item, 0), Some(&t.token), &held).await;
    let named = rest.headers()["content-disposition"].to_str().unwrap().to_owned();
    let status = rest.status();
    let rest = to_bytes(rest.into_body(), usize::MAX).await.unwrap();

    assert!(joined(&lanes) == whole, "the lanes do not make the download");
    assert_eq!(status, StatusCode::PARTIAL_CONTENT);
    assert!(rest == lanes[0][10..]);
    assert!(named.contains("Heat.mp4"), "{named}");
}

#[tokio::test]
async fn a_download_that_is_being_made_is_cut_as_it_is_written() {
    let test = "a_download_that_is_being_made_is_cut_as_it_is_written";
    if let Some(mut again) = alone(&format!("api::it_offline_downloads::lanes::{test}")) {
        let dir = kroma_testing::temp_dir("lanes-slow-ffmpeg");
        let path = with_an_ffmpeg_that_waits(dir.path());
        assert!(again.env("PATH", path).status().unwrap().success());
        return;
    }
    let t = cut_for_everyone();
    let item = seed_playable_item(&t.state, "Heat", b"a film");
    followable(&t, &item, "video=h264").await;

    let begun = opened(&t.app, &lane_of(&item, 2), Some(&t.token), &[]).await;
    let sent = begun.headers().clone();
    let (carried, ()) = tokio::join!(to_bytes(begun.into_body(), usize::MAX), let_that_ffmpeg_end());

    assert!(!sent.contains_key("content-length"));
    assert_eq!(sent["accept-ranges"], "bytes");
    assert_eq!(carried.unwrap().len(), 30 * STRIPE);
}

#[tokio::test]
async fn a_lane_is_refused_while_nothing_is_made_and_where_there_is_no_such_one() {
    let t = cut_for_everyone();
    let item = playable(&t).await;
    let no_such_one = lane_of(&item, 3);

    let (not_made, _) = t.owner().get(&lane_of(&item, 0)).await;
    let (unknown, _) = t.owner().get(&no_such_one).await;

    assert_eq!(not_made, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(unknown, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_lane_is_not_found_for_whoever_downloads_on_one_connection_or_may_not_see_the_title() {
    let t = test_app();
    let item = demo_item_id("Islands");
    let (viewer_id, limited) = t.member("viewer");
    grant_libraries(&t.state, &viewer_id, &[demo_library_ids().0]);

    let (off, _) = t.owner().get(&lane_of(&item, 0)).await;
    flags::choose(&t.state, Flag::ParallelDownloads, &Audience::Everyone);
    let (outside, _) = t.signed_in(&limited).get(&lane_of(&item, 0)).await;

    assert_eq!([off, outside], [StatusCode::NOT_FOUND; 2]);
}

#[tokio::test]
async fn a_lane_does_not_share_a_connection() {
    let t = cut_for_everyone();
    let item = playable(&t).await;
    let asked = Request::get(lane_of(&item, 0))
        .version(Version::HTTP_2)
        .header("authorization", format!("Bearer {}", t.token))
        .extension(ConnectInfo(NEIGHBOUR))
        .body(Body::empty());

    let answer = t.app.clone().oneshot(asked.unwrap()).await.unwrap();

    assert_eq!(answer.status(), StatusCode::MISDIRECTED_REQUEST);
}

#[tokio::test]
async fn a_lane_that_ends_before_the_asked_byte_has_no_name() {
    let t = cut_for_everyone();
    let item = playable(&t).await;
    prepared(&t, &item).await;
    let past_its_end = [("range", "bytes=999999999-")];

    let answer = opened(&t.app, &lane_of(&item, 0), Some(&t.token), &past_its_end).await;

    assert_eq!(answer.status(), StatusCode::RANGE_NOT_SATISFIABLE);
    assert!(!answer.headers().contains_key("content-disposition"));
}
