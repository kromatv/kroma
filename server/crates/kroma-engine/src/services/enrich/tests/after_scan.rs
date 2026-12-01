use std::collections::HashSet;

use super::super::maybe_spawn;
use super::support::*;
use crate::test_support::{seed_movie, test_state_enriching};

#[test]
fn a_pass_after_a_scan_is_measured_as_a_job_of_its_own() {
    let _tmdb = shared_tmdb();
    let state = test_state_enriching("key");
    seed_movie(&state, MOVIE_ID);
    let mut events = state.events.subscribe();

    maybe_spawn(&state, &HashSet::new());

    while !events
        .blocking_recv()
        .unwrap()
        .payload_for("anyone")
        .is_some_and(|p| p.contains("enrich.completed"))
    {}
    let jobs = kroma_perf::profiler()
        .overview(kroma_perf::Window::Hour)
        .jobs;
    assert!(jobs.iter().any(|job| job.name == "metadata.after_scan"));
}
