use super::super::engine::engine_for;
use super::super::jobs::Job;
use super::super::process::{process_job, Outcome};
use super::support::*;
use crate::infra::metadata::Target;

fn movie_job(resolved: Option<u64>, refetch: Option<u64>) -> Job {
    Job {
        id: MOVIE_ID.into(),
        target: Target::Movie,
        title: "Title m1".into(),
        year: None,
        is_show: false,
        resolved_tmdb: resolved,
        pin: None,
        refetch,
        unasked: None,
    }
}

#[test]
fn a_settled_movie_only_fills_the_languages_it_lacks() {
    let tmdb = tmdb();
    let state = state_with_movie();
    let eng = engine_for(&state, "key".into());

    let outcome = process_job(&eng, movie_job(Some(MOVIE_TMDB), None));

    assert_eq!(outcome, Outcome::Resolved);
    assert!(tmdb.requests().iter().all(|r| r.starts_with("/movie/603")));
    assert!(!tmdb.requests().is_empty());
}

#[test]
fn a_movie_whose_art_was_cleared_is_fetched_again_by_id() {
    let tmdb = tmdb();
    let state = state_with_movie();
    let eng = engine_for(&state, "key".into());

    process_job(&eng, movie_job(None, Some(MOVIE_TMDB)));

    assert_eq!(tmdb_id_of_movie(&state), Some(MOVIE_TMDB));
    assert!(tmdb.requests().iter().all(|r| !r.starts_with("/search")));
}

#[test]
fn a_miss_is_counted_and_nothing_is_stored() {
    let _tmdb = tmdb_with_nothing_found();
    let state = state_with_movie();
    let eng = engine_for(&state, "key".into());

    let outcome = process_job(&eng, movie_job(None, None));

    assert_eq!(outcome, Outcome::Missed);
    assert_eq!(tmdb_id_of_movie(&state), None);
}

#[test]
fn a_settled_show_with_unreachable_tmdb_still_counts_as_resolved() {
    let _tmdb = tmdb_with_nothing_found();
    let state = state_with_show();
    let eng = engine_for(&state, "key".into());
    let job = Job {
        id: SHOW_ID.into(),
        target: Target::Tv,
        title: "Show s1".into(),
        year: None,
        is_show: true,
        resolved_tmdb: Some(SHOW_TMDB),
        pin: None,
        refetch: None,
        unasked: None,
    };

    let outcome = process_job(&eng, job);

    assert_eq!(outcome, Outcome::Resolved);
}
