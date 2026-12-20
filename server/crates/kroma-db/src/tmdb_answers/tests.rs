use super::*;
use crate::testing::temp_pool;

fn answer(key: &str, read_at_ms: i64, body: &str) -> TmdbAnswer {
    TmdbAnswer {
        key: key.to_owned(),
        read_at_ms,
        body: body.to_owned(),
    }
}

#[test]
fn nothing_is_kept_under_a_key_never_written() {
    let pool = temp_pool("tmdb-answers-none");

    let kept = tmdb_answer(&pool, "detail:movie:603:fr-FR").unwrap();

    assert_eq!(kept, None);
}

#[test]
fn a_kept_answer_reads_back_as_it_was_written() {
    let pool = temp_pool("tmdb-answers-kept");

    keep_tmdb_answer(
        &pool,
        &answer("detail:movie:603:fr-FR", 1_000, "{\"a\":1}"),
        0,
    )
    .unwrap();

    let kept = tmdb_answer(&pool, "detail:movie:603:fr-FR").unwrap();
    assert_eq!(
        kept,
        Some(answer("detail:movie:603:fr-FR", 1_000, "{\"a\":1}"))
    );
}

#[test]
fn a_newer_answer_takes_the_place_of_the_one_under_its_key() {
    let pool = temp_pool("tmdb-answers-newer");
    keep_tmdb_answer(&pool, &answer("videos:tv:1399:fr", 1_000, "[1]"), 0).unwrap();

    keep_tmdb_answer(&pool, &answer("videos:tv:1399:fr", 2_000, "[2]"), 0).unwrap();

    let kept = tmdb_answer(&pool, "videos:tv:1399:fr").unwrap();
    assert_eq!(kept, Some(answer("videos:tv:1399:fr", 2_000, "[2]")));
}

#[test]
fn keeping_an_answer_drops_the_ones_read_too_long_ago() {
    let pool = temp_pool("tmdb-answers-pruned");
    keep_tmdb_answer(&pool, &answer("old", 1_000, "{}"), 0).unwrap();
    keep_tmdb_answer(&pool, &answer("edge", 5_000, "{}"), 0).unwrap();

    keep_tmdb_answer(&pool, &answer("new", 9_000, "{}"), 5_000).unwrap();

    assert_eq!(tmdb_answer(&pool, "old").unwrap(), None);
    assert!(tmdb_answer(&pool, "edge").unwrap().is_some());
    assert!(tmdb_answer(&pool, "new").unwrap().is_some());
}
