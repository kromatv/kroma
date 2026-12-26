use std::cell::Cell;

use anyhow::bail;

use super::*;

fn refused() -> Result<()> {
    bail!("the disk is busy")
}

#[test]
fn a_start_that_failed_runs_again_on_the_next_call_and_never_after_it_succeeded() {
    let start = Start::new();
    let runs = Cell::new(0);
    let counted = || {
        runs.set(runs.get() + 1);
        Ok(())
    };

    assert_eq!(
        start.for_a_call(refused),
        Err("the disk is busy".to_string())
    );
    assert!(!start.is_done());

    assert_eq!(start.for_a_call(counted), Ok(()));
    assert_eq!(start.for_a_call(counted), Ok(()));
    assert!(start.is_done());
    assert_eq!(runs.get(), 1);
}

#[test]
fn a_turn_starts_the_module_and_leaves_a_failed_one_alone_for_five_seconds() {
    let start = Start::new();
    let must_wait = || panic!("started again too early");

    assert!(start.for_a_turn(Instant::now(), refused));
    let failed = start.failed_at().unwrap();

    assert!(start.for_a_turn(failed + AGAIN_AFTER - Duration::from_millis(1), must_wait));
    assert!(!start.for_a_turn(failed + AGAIN_AFTER, || Ok(())));
    assert!(!start.for_a_turn(failed, must_wait));
}

#[test]
fn a_call_does_not_wait_for_the_next_turn() {
    let start = Start::new();

    assert!(start.for_a_turn(Instant::now(), refused));

    assert_eq!(start.for_a_call(|| Ok(())), Ok(()));
}
