use axum::body::to_bytes;
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::Response;

use super::*;
use crate::offline::Lane;

const BLOCK: u64 = 1 << 20;

fn lane(nth: usize) -> Lane {
    Lane::new((nth, 3), BLOCK).unwrap()
}

fn carried_by(nth: usize, bytes: &[u8]) -> Vec<u8> {
    let own = |(at, _): &(usize, &[u8])| at % 3 == nth;
    let blocks = bytes.chunks(BLOCK as usize).enumerate().filter(own);
    blocks.flat_map(|(_, block)| block.to_vec()).collect()
}

async fn asked(writing: &Writing, lane: Lane, headers: &HeaderMap) -> Response {
    let follow = writing.prepared.follow(writing.recipe.clone()).await;
    follow.unwrap().stream_lane(lane, (headers, Unmetered))
}

fn going_on(from: usize, tag: &HeaderValue) -> HeaderMap {
    let range = HeaderValue::from_str(&format!("bytes={from}-")).unwrap();
    HeaderMap::from_iter([(header::RANGE, range), (header::IF_RANGE, tag.clone())])
}

#[tokio::test]
async fn the_lanes_of_a_download_carry_it_while_it_is_made() {
    let dir = kroma_testing::temp_dir("offline-lanes-made");
    let writing = Writing::start(dir.path());
    let mut bodies = Vec::new();
    for nth in 0..3 {
        bodies.push(asked(&writing, lane(nth), &HeaderMap::new()).await.into_body());
    }

    let first = bodies.remove(0);
    let (early, failure, first) = taken_within(first, Duration::from_millis(600)).await;
    writing.made();
    let (late, late_failure, _) = taken_within(first, Duration::from_secs(5)).await;

    assert!(failure.is_none() && late_failure.is_none());
    assert_eq!(early.len() as u64, BLOCK, "the end is kept back");
    assert_eq!([early, late].concat(), carried_by(0, &writing.bytes));
    for (body, nth) in bodies.into_iter().zip(1..) {
        let whole = to_bytes(body, usize::MAX).await.unwrap();
        assert!(whole == carried_by(nth, &writing.bytes), "lane {nth}");
    }
}

#[tokio::test]
async fn a_lane_that_broke_goes_on_while_the_download_is_made() {
    let dir = kroma_testing::temp_dir("offline-lanes-resumed");
    let writing = Writing::start(dir.path());
    let begun = asked(&writing, lane(0), &HeaderMap::new()).await;
    let tag = begun.headers()[header::ETAG].clone();

    let again = asked(&writing, lane(0), &going_on(700_000, &tag)).await;
    let anew = asked(&writing, lane(0), &going_on(700_000, &HeaderValue::from_static("\"other\""))).await;
    let status = [again.status(), anew.status()];
    let range = again.headers()[header::CONTENT_RANGE].clone();
    let (rest, failure, _) = taken_within(again.into_body(), Duration::from_millis(600)).await;

    assert_eq!(begun.status(), StatusCode::OK);
    assert_eq!(status, [StatusCode::PARTIAL_CONTENT, StatusCode::OK]);
    assert!(range.to_str().unwrap().starts_with("bytes 700000-"), "{range:?}");
    assert!(failure.is_none());
    assert!(rest == writing.bytes[700_000..BLOCK as usize]);
}

#[tokio::test]
async fn a_lane_with_no_block_left_ends_with_the_download() {
    let dir = kroma_testing::temp_dir("offline-lanes-short");
    let writing = Writing::start(dir.path());
    let last = Lane::new((7, 8), BLOCK).unwrap();

    let body = asked(&writing, last, &HeaderMap::new()).await.into_body();
    writing.made();

    assert!(to_bytes(body, usize::MAX).await.unwrap().is_empty());
}

#[tokio::test]
async fn a_lane_whose_pass_fails_ends_in_an_error() {
    let dir = kroma_testing::temp_dir("offline-lanes-failed");
    let writing = Writing::start(dir.path());

    let body = asked(&writing, lane(1), &HeaderMap::new()).await.into_body();
    writing.prepared.0.finish(&writing.key, Err("ffmpeg died".to_owned()));

    assert!(to_bytes(body, usize::MAX).await.is_err());
}

#[tokio::test]
async fn a_light_download_knows_how_far_each_lane_got() {
    let dir = kroma_testing::temp_dir("offline-lanes-light");
    let light = Interest::in_film(dir.path().join("in.mkv"));
    let writing = Writing::making(dir.path(), Some(light.clone()));
    let begun = asked(&writing, lane(1), &HeaderMap::new()).await;
    let tag = begun.headers()[header::ETAG].clone();
    drop(begun);

    let again = asked(&writing, lane(1), &going_on(500_000, &tag)).await;
    let (taken, _, body) = taken_within(again.into_body(), Duration::from_millis(400)).await;
    let sent = light.flow().map(|flow| flow.sent);
    drop(body);

    assert_eq!(taken.len() as u64, BLOCK + 1234 - 500_000);
    assert!((sent.unwrap() - (BLOCK + 1234) as f64 * 8e-6).abs() < 1e-9, "{sent:?}");
    assert_eq!(light.flow(), None);
}
