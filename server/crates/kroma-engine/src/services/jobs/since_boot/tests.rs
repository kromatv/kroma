use super::*;

const SCAN: JobKey = JobKey("library.scan");

#[test]
fn a_job_nothing_has_ended_for_since_boot_may_be_failing() {
    let seen = SinceBoot::default();

    assert!(seen.may_be_failing(SCAN));
}

#[test]
fn a_success_leaves_nothing_to_resolve_until_the_next_failure() {
    let seen = SinceBoot::default();

    seen.succeeded(SCAN);
    let after_a_success = seen.may_be_failing(SCAN);
    seen.failed(SCAN);

    assert!(!after_a_success);
    assert!(seen.may_be_failing(SCAN));
}

#[test]
fn a_job_is_pruned_at_most_once_an_hour() {
    let seen = SinceBoot::default();

    let at_boot = seen.prune_due(SCAN, 10);
    seen.pruned(SCAN, 10);

    assert!(at_boot);
    assert!(!seen.prune_due(SCAN, 10 + PRUNE_EVERY_MS - 1));
    assert!(seen.prune_due(SCAN, 10 + PRUNE_EVERY_MS));
}

#[test]
fn each_job_keeps_its_own_prune_clock() {
    let seen = SinceBoot::default();

    seen.pruned(SCAN, 10);

    assert!(seen.prune_due(JobKey("cache.cleanup"), 10));
}
