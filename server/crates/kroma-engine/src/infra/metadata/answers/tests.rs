use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc};

use anyhow::anyhow;
use kroma_db::testing::temp_pool;

use super::*;

const NOW: i64 = 1_000_000_000_000;
const FRESH: i64 = 60_000;

fn ask(key: &str) -> Ask<'_> {
    Ask {
        at: At { key, now_ms: NOW },
        fresh_ms: FRESH,
    }
}

fn read_at(pool: &Pool, key: &str, value: u32, at_ms: i64) {
    kept_at(pool, &At { key, now_ms: at_ms }, &value);
}

fn counted(reads: &Arc<AtomicUsize>, value: u32) -> impl FnOnce() -> Result<u32> + Send + 'static {
    let reads = Arc::clone(reads);
    move || {
        reads.fetch_add(1, Ordering::SeqCst);
        Ok(value)
    }
}

fn body_of(pool: &Pool, key: &str) -> Option<(i64, String)> {
    tmdb_answer(pool, key)
        .unwrap()
        .map(|answer| (answer.read_at_ms, answer.body))
}

#[test]
fn with_nothing_kept_the_answer_is_read_now_and_kept() {
    let pool = temp_pool("answers-first");
    let reads = Arc::new(AtomicUsize::new(0));

    let (value, behind) = answered(&pool, &ask("first"), counted(&reads, 7)).unwrap();

    assert_eq!(value, 7);
    assert!(behind.is_none());
    assert_eq!(reads.load(Ordering::SeqCst), 1);
    assert_eq!(body_of(&pool, "first"), Some((NOW, "7".to_owned())));
}

#[test]
fn a_fresh_answer_is_answered_without_reading_again() {
    let pool = temp_pool("answers-fresh");
    read_at(&pool, "fresh", 3, NOW - FRESH + 1);
    let reads = Arc::new(AtomicUsize::new(0));

    let (value, behind) = answered(&pool, &ask("fresh"), counted(&reads, 9)).unwrap();

    assert_eq!(value, 3);
    assert!(behind.is_none());
    assert_eq!(reads.load(Ordering::SeqCst), 0);
}

#[test]
fn a_stale_answer_is_answered_while_it_is_read_again_behind() {
    let pool = temp_pool("answers-stale");
    read_at(&pool, "stale", 3, NOW - FRESH);
    let reads = Arc::new(AtomicUsize::new(0));

    let (value, behind) = answered(&pool, &ask("stale"), counted(&reads, 9)).unwrap();
    behind.expect("read behind").join().unwrap();

    assert_eq!(value, 3);
    assert_eq!(reads.load(Ordering::SeqCst), 1);
    assert_eq!(
        body_of(&pool, "stale").map(|(_, body)| body),
        Some("9".to_owned())
    );
    assert!(!reading().contains("stale"));
}

#[test]
fn a_stale_answer_is_read_again_once_at_a_time() {
    let pool = temp_pool("answers-once");
    read_at(&pool, "once", 3, NOW - FRESH);
    let (release, wait) = mpsc::channel::<()>();
    let first = move || {
        wait.recv().ok();
        Ok(9)
    };

    let (_, behind) = answered(&pool, &ask("once"), first).unwrap();
    let (value, second) = answered(&pool, &ask("once"), || Ok(5)).unwrap();
    release.send(()).unwrap();
    behind.expect("first read behind").join().unwrap();

    assert_eq!(value, 3);
    assert!(second.is_none());
}

#[test]
fn a_stale_read_that_fails_leaves_the_kept_answer() {
    let pool = temp_pool("answers-stale-failed");
    read_at(&pool, "kept", 3, NOW - FRESH);

    let (_, behind) = answered(&pool, &ask("kept"), || Err::<u32, _>(anyhow!("down"))).unwrap();
    behind.expect("read behind").join().unwrap();

    assert_eq!(body_of(&pool, "kept"), Some((NOW - FRESH, "3".to_owned())));
    assert!(!reading().contains("kept"));
}

#[test]
fn an_answer_read_a_week_ago_is_read_again_now() {
    let pool = temp_pool("answers-week");
    read_at(&pool, "week", 3, NOW - KEPT_FOR_MS);
    let reads = Arc::new(AtomicUsize::new(0));

    let (value, behind) = answered(&pool, &ask("week"), counted(&reads, 9)).unwrap();

    assert_eq!(value, 9);
    assert!(behind.is_none());
    assert_eq!(reads.load(Ordering::SeqCst), 1);
}

#[test]
fn an_answer_read_just_under_a_week_ago_is_still_answered() {
    let pool = temp_pool("answers-under-week");
    read_at(&pool, "under", 3, NOW - KEPT_FOR_MS + 1);

    let (value, behind) = answered(&pool, &ask("under"), || Ok(9)).unwrap();
    behind.expect("read behind").join().unwrap();

    assert_eq!(value, 3);
}

#[test]
fn a_kept_body_that_no_longer_reads_is_read_again_now() {
    let pool = temp_pool("answers-unreadable");
    kept_at(&pool, &ask("shape").at, &"not a number");

    let (value, _) = answered(&pool, &ask("shape"), || Ok(4_u32)).unwrap();

    assert_eq!(value, 4);
}

#[test]
fn a_failed_first_read_keeps_nothing() {
    let pool = temp_pool("answers-failed");

    let failed = answered(&pool, &ask("failed"), || Err::<u32, _>(anyhow!("down")));

    assert!(failed.is_err());
    assert_eq!(body_of(&pool, "failed"), None);
}

#[test]
fn an_answer_that_cannot_be_kept_is_answered_all_the_same() {
    let pool = temp_pool("answers-not-kept");
    pool.sql("DROP TABLE tmdb_answers");

    let (value, _) = answered(&pool, &ask("lost"), || Ok(4_u32)).unwrap();

    assert_eq!(value, 4);
}

#[test]
fn keeping_an_answer_drops_those_read_more_than_a_week_before() {
    let pool = temp_pool("answers-pruned");
    read_at(&pool, "old", 1, NOW - KEPT_FOR_MS - 1);
    read_at(&pool, "edge", 1, NOW - KEPT_FOR_MS + 1);

    read_at(&pool, "new", 2, NOW);

    assert_eq!(body_of(&pool, "old"), None);
    assert!(body_of(&pool, "edge").is_some());
}

#[test]
fn the_answer_kept_now_is_the_one_the_next_ask_gets() {
    let pool = temp_pool("answers-kept-now");

    keep(&pool, "now", &11_u32);

    let value: u32 = kept(
        &pool,
        &Kept {
            key: "now",
            fresh_ms: FRESH,
        },
        || Ok(0),
    )
    .unwrap();
    assert_eq!(value, 11);
}
