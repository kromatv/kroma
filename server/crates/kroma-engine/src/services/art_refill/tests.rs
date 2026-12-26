use std::time::{Duration, Instant};

use super::*;
use crate::test_support::test_state;

const UNKNOWN: &str = "0000000000000000.webp";

fn misses_at(inflight: &Inflight, count: usize, at: Instant) {
    for n in 0..count {
        inflight.remember_miss(&format!("{n:016x}.webp"), at);
    }
}

#[tokio::test]
async fn a_beside_name_that_no_row_names_takes_no_lock() {
    let state = test_state();

    let found = refill(&state, "beside-0123456789abcdef.webp").await;

    assert!(!found);
    assert!(held(&state.art_refills.locks).is_empty());
}

#[tokio::test]
async fn an_unknown_name_is_remembered_as_a_miss() {
    let state = test_state();

    let found = refill(&state, UNKNOWN).await;

    assert!(!found);
    assert!(state.art_refills.missed_lately(UNKNOWN, Instant::now()));
}

#[tokio::test]
async fn a_portrait_found_on_tmdb_is_put_back_without_searching_every_title() {
    let state = test_state();
    let source = "https://image.tmdb.org/t/p/w185/ana.jpg";
    let name = format!("{}.webp", kroma_primitives::short_hash(source));
    let kept = db::people_found::Found {
        tmdb_id: Some(7),
        profile_url: Some(format!("{}{name}", image::PUBLIC_PREFIX)),
        profile_source: Some(source.into()),
    };
    db::people_found::keep(&state.db, "Ana", &kept).unwrap();
    let images = image::images_dir(&state.config.data_dir);
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join(&name), b"webp").unwrap();
    let searches = Arc::clone(&state.art_refills.searches);
    let _every_search = searches.acquire_many_owned(2).await.unwrap();

    let found = tokio::time::timeout(Duration::from_secs(5), refill(&state, &name)).await;

    assert_eq!(found, Ok(true));
}

#[test]
fn a_picture_inside_a_video_is_not_cached_once_the_video_is_gone() {
    let dir = kroma_testing::temp_dir("art-refill-gone");
    let source = db::art_beside::Source {
        path: "/gone.mkv".into(),
        stream: Some(1),
        role: "poster".into(),
    };

    let cached = cache_kept(&source, &dir.path().join("poster.webp"));

    assert!(!cached);
}

#[test]
fn a_miss_is_searched_for_again_after_a_minute() {
    let inflight = Inflight::default();
    let at = Instant::now();
    inflight.remember_miss(UNKNOWN, at);

    let later = inflight.missed_lately(UNKNOWN, at + Duration::from_secs(61));

    assert!(!later);
    assert!(inflight.missed_lately(UNKNOWN, at + Duration::from_secs(59)));
}

#[test]
fn a_full_list_of_misses_drops_the_expired_ones_first() {
    let inflight = Inflight::default();
    let at = Instant::now();
    misses_at(&inflight, MISSES_KEPT - 1, at);
    inflight.remember_miss("fresh.webp", at + Duration::from_secs(30));

    inflight.remember_miss(UNKNOWN, at + Duration::from_secs(61));

    assert_eq!(held(&inflight.misses).len(), 2);
    assert!(inflight.missed_lately("fresh.webp", at + Duration::from_secs(61)));
}

#[test]
fn a_full_list_of_recent_misses_starts_over() {
    let inflight = Inflight::default();
    let at = Instant::now();
    misses_at(&inflight, MISSES_KEPT, at);

    inflight.remember_miss(UNKNOWN, at + Duration::from_secs(1));

    assert_eq!(held(&inflight.misses).len(), 1);
}
