use std::sync::atomic::{AtomicUsize, Ordering};

use super::*;
use crate::infra::events::ServerEvent;
use crate::test_support::test_state;

static PASSES: AtomicUsize = AtomicUsize::new(0);

const COUNTED: Follow = Follow {
    job: "settle.test",
    version: |state| state.events.catalog_version(),
    pass: |_| {
        PASSES.fetch_add(1, Ordering::SeqCst);
    },
};

fn announce(state: &SharedState, id: &str) {
    state
        .events
        .publish(ServerEvent::ItemUpdated { id: id.into() });
}

async fn passes_reach(count: usize) {
    for _ in 0..500 {
        if PASSES.load(Ordering::SeqCst) >= count {
            return;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("the pass did not run after the change settled");
}

#[test]
fn what_is_followed_is_settled_after_a_change_it_saw_twice_in_a_row() {
    let mut settled = Settled::at(4);

    let ticks = [4, 5, 6, 6, 6, 7, 7].map(|version| settled.moved_and_quiet(version));

    assert_eq!(ticks, [false, false, false, true, false, false, true]);
}

#[test]
fn a_long_pass_is_followed_by_a_rest_nine_times_as_long() {
    let every = Duration::from_secs(5);

    let rests = [100, 2_000].map(|pass| rest_after(Duration::from_millis(pass), every));

    assert_eq!(rests, [every, Duration::from_secs(18)]);
}

#[tokio::test]
async fn a_burst_of_changes_runs_the_pass_once_it_settles_and_not_again_until_the_next() {
    let state = test_state();

    let follower = after_settling(state.clone(), Duration::from_millis(10), COUNTED);
    announce(&state, "m0");
    announce(&state, "m1");
    passes_reach(1).await;
    tokio::time::sleep(Duration::from_millis(60)).await;
    let after_one_burst = PASSES.load(Ordering::SeqCst);
    follower.abort();

    assert_eq!(after_one_burst, 1);
}
