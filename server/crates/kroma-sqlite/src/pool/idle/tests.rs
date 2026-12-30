use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Barrier;
use std::thread;
use std::time::Duration;

use anyhow::{bail, Result};

use super::{Idle, Kept, Patience};
use crate::testing::{temp_pool, TempPool};

const LONG: Duration = Duration::from_secs(60);
const SHORT: Duration = Duration::from_millis(1);

fn keeping(most: usize, while_none_comes_back: Duration, in_all: Duration) -> Idle {
    Idle {
        patience: Patience {
            while_none_comes_back,
            in_all,
        },
        ..Idle::of(most)
    }
}

fn opened(pool: &TempPool, idle: &Idle) -> Result<Kept> {
    Ok(Kept {
        _alive: idle.counted(),
        ..pool.open()?
    })
}

fn refused() -> Result<Kept> {
    bail!("a connection was opened")
}

#[test]
fn a_caller_past_those_kept_gets_the_one_that_comes_back() {
    let pool = temp_pool("idle-comes-back");
    let idle = keeping(1, LONG, LONG);
    let only = idle.take_or(|| opened(&pool, &idle)).unwrap();

    let reused = thread::scope(|scope| {
        let waiting = scope.spawn(|| idle.take_or(refused).is_ok());
        thread::sleep(20 * SHORT);
        idle.put(only);
        waiting.join().unwrap()
    });

    assert!(reused);
}

#[test]
fn a_burst_opens_no_more_than_are_kept() {
    let pool = temp_pool("idle-burst");
    let (idle, opens) = (keeping(4, LONG, LONG), AtomicUsize::new(0));
    let ask = || {
        let kept = idle.take_or(|| {
            opens.fetch_add(1, Ordering::Relaxed);
            opened(&pool, &idle)
        });
        thread::sleep(SHORT);
        idle.put(kept.unwrap());
    };

    thread::scope(|scope| (0..40).for_each(|_| drop(scope.spawn(ask))));

    let opens = opens.load(Ordering::Relaxed);
    assert!((1..=4).contains(&opens), "{opens} connections");
    assert_eq!(idle.kept(), opens);
}

#[test]
fn one_more_is_opened_when_none_comes_back() {
    let pool = temp_pool("idle-none-back");
    let idle = keeping(1, SHORT, LONG);
    let open = || idle.take_or(|| opened(&pool, &idle));

    let taken = [open(), open()];

    assert!(taken.iter().all(Result::is_ok));
}

#[test]
fn one_more_is_opened_for_a_caller_who_waited_enough_in_all() {
    let pool = temp_pool("idle-in-all");
    let idle = keeping(1, LONG, Duration::ZERO);
    let open = || idle.take_or(|| opened(&pool, &idle));

    let taken = [open(), open()];

    assert!(taken.iter().all(Result::is_ok));
}

#[test]
fn past_those_kept_one_is_opened_at_a_time() {
    let pool = temp_pool("idle-one-opening");
    let idle = keeping(0, SHORT, LONG);
    let (begun, told) = (Barrier::new(2), Barrier::new(2));
    let when_told = || {
        begun.wait();
        told.wait();
        opened(&pool, &idle)
    };

    let (waited, opened) = thread::scope(|scope| {
        let first = scope.spawn(|| idle.take_or(when_told).is_ok());
        begun.wait();
        let second = scope.spawn(|| idle.take_or(|| opened(&pool, &idle)).is_ok());
        thread::sleep(20 * SHORT);
        let waited = !second.is_finished();
        told.wait();
        (waited, first.join().unwrap() && second.join().unwrap())
    });

    assert!(waited && opened);
}

#[test]
fn an_opening_that_failed_leaves_its_turn_to_the_next() {
    let pool = temp_pool("idle-failed");
    let idle = keeping(0, SHORT, LONG);

    let failed = idle.take_or(refused).is_err();
    let next = idle.take_or(|| opened(&pool, &idle)).is_ok();

    assert_eq!((failed, next), (true, true));
}
