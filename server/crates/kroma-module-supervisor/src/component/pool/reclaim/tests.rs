use super::*;

const MIB: usize = 1024 * 1024;

fn idle(running: bool, since: Duration, bytes: usize) -> Idle {
    Idle {
        running,
        since,
        bytes,
    }
}

#[test]
fn an_instance_idle_for_its_lifetime_is_dropped() {
    let lifetime = Lifetimes::DEFAULT.worker;

    assert!(idle(false, lifetime, 0).outlived(lifetime));
}

#[test]
fn an_instance_with_work_still_running_is_kept() {
    let lifetime = Lifetimes::DEFAULT.worker;

    assert!(!idle(true, lifetime * 10, 0).outlived(lifetime));
}

#[test]
fn an_instance_used_within_its_lifetime_is_kept() {
    let lifetime = Lifetimes::DEFAULT.worker;

    assert!(!idle(false, lifetime / 2, 0).outlived(lifetime));
}

#[test]
fn a_primary_holding_a_model_gives_it_back_once_idle_for_ten_minutes() {
    let lifetimes = Lifetimes::DEFAULT;

    assert!(lifetimes.retires_primary(idle(false, lifetimes.primary, 105 * MIB), 2));
    assert!(!lifetimes.retires_primary(idle(false, lifetimes.primary / 2, 105 * MIB), 2));
}

#[test]
fn a_primary_holding_little_is_kept() {
    let lifetimes = Lifetimes::DEFAULT;

    assert!(!lifetimes.retires_primary(idle(false, lifetimes.primary * 6, 20 * MIB), 2));
}

#[test]
fn the_primary_of_a_module_that_runs_one_instance_is_kept() {
    let lifetimes = Lifetimes::DEFAULT;

    assert!(!lifetimes.retires_primary(idle(false, lifetimes.primary * 6, 105 * MIB), 1));
}

#[test]
fn a_primary_with_work_still_running_is_kept() {
    let lifetimes = Lifetimes::DEFAULT;

    assert!(!lifetimes.retires_primary(idle(true, lifetimes.primary * 6, 105 * MIB), 2));
}
