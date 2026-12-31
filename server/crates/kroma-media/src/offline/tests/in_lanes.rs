use axum::body::to_bytes;
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};

use super::sent::{DOLBY, film, keeping};
use super::*;
use crate::Unmetered;
use crate::offline::made::{Kept, Made};

const BLOCK: u64 = 64 << 10;

async fn whole(made: &Made) -> Vec<u8> {
    let answer = made.stream(&HeaderMap::new(), Unmetered).await;
    to_bytes(answer.into_body(), usize::MAX).await.unwrap().to_vec()
}

async fn put_together(made: &Made, block: u64) -> Vec<u8> {
    let mut lanes = Vec::new();
    for nth in 0..4 {
        let lane = Lane::new((nth, 4), block).unwrap();
        let answer = made.stream_lane(lane, (&HeaderMap::new(), Unmetered)).await;
        let length = answer.headers()[header::CONTENT_LENGTH].to_str().unwrap().to_owned();
        let body = to_bytes(answer.into_body(), usize::MAX).await.unwrap();
        assert_eq!(length, body.len().to_string());
        lanes.push(body.chunks(block as usize).map(<[u8]>::to_vec).collect::<Vec<_>>());
    }
    let turns = lanes.iter().map(Vec::len).max().unwrap();
    (0..turns).flat_map(|turn| lanes.iter().filter_map(move |lane| lane.get(turn))).flatten().copied().collect()
}

#[tokio::test]
async fn a_download_in_a_file_comes_whole_in_lanes() {
    let dir = kroma_testing::temp_dir("offline-lanes-file");
    let path = dir.path().join("film.mp4");
    let bytes: Vec<u8> = (0..9 * BLOCK + 77).map(|at| (at % 249) as u8).collect();
    std::fs::write(&path, &bytes).unwrap();
    let made = Made { tag: "film-1".to_owned(), kept: Kept::File(path) };

    assert!(put_together(&made, BLOCK).await == bytes);
    assert!(put_together(&made, bytes.len() as u64 / 4 + 1).await == bytes);
}

#[tokio::test]
async fn a_download_made_as_it_is_sent_comes_whole_in_lanes() {
    let dir = kroma_testing::temp_dir("offline-lanes-sent");
    let source = film(dir.path(), "film.mp4", &DOLBY);
    let prepared = Prepared::open(dir.path().join("offline"));
    let made = prepared.ready(keeping(&source, Sound::Copied)).await.unwrap();

    let bytes = whole(&made).await;

    assert!(bytes.len() as u64 > 4 * BLOCK, "{}", bytes.len());
    assert!(put_together(&made, bytes.len() as u64 / 4 + 1).await == bytes);
}

#[tokio::test]
async fn a_lane_goes_on_from_where_it_broke() {
    let dir = kroma_testing::temp_dir("offline-lanes-range");
    let path = dir.path().join("film.mp4");
    let bytes: Vec<u8> = (0..9 * BLOCK).map(|at| (at % 249) as u8).collect();
    std::fs::write(&path, &bytes).unwrap();
    let made = Made { tag: "film-1".to_owned(), kept: Kept::File(path) };
    let second = Lane::new((1, 4), BLOCK).unwrap();
    let asked = HeaderMap::from_iter([
        (header::RANGE, HeaderValue::from_static("bytes=65530-")),
        (header::IF_RANGE, HeaderValue::from_str(&format!("\"{}\"", second.tag("film-1"))).unwrap()),
    ]);

    let answer = made.stream_lane(second, (&asked, Unmetered)).await;

    assert_eq!(answer.status(), StatusCode::PARTIAL_CONTENT);
    assert_eq!(answer.headers()[header::CONTENT_RANGE], "bytes 65530-131071/131072");
    let rest = to_bytes(answer.into_body(), usize::MAX).await.unwrap();
    let block = |nth: u64| &bytes[(nth * BLOCK) as usize..((nth + 1) * BLOCK) as usize];
    assert!(rest[..6] == block(1)[65530..] && rest[6..] == *block(5));
}

#[tokio::test]
async fn a_file_that_is_gone_is_not_found_in_lanes_either() {
    let made = Made { tag: "film-1".to_owned(), kept: Kept::File("/nonexistent/film.mp4".into()) };

    let answer = made.stream_lane(Lane::new((0, 4), BLOCK).unwrap(), (&HeaderMap::new(), Unmetered)).await;

    assert_eq!(answer.status(), StatusCode::NOT_FOUND);
}
