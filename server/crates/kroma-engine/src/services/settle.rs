//! A pass run in the background once what it follows has moved and then held
//! still, so a burst of changes costs one pass instead of one each.

use std::time::Duration;

use tokio::task::JoinHandle;

use crate::state::SharedState;

/// What [`after_settling`] runs, and the counter it watches move.
#[derive(Clone, Copy)]
pub(crate) struct Follow {
    pub job: &'static str,
    pub version: fn(&SharedState) -> u64,
    pub pass: fn(&SharedState),
}

/// Run `follow.pass` as job `follow.job` for as long as the server runs, each
/// time `follow.version` has moved and then held still for one `every`.
pub(crate) fn after_settling(
    state: SharedState,
    every: Duration,
    follow: Follow,
) -> JoinHandle<()> {
    let mut settled = Settled::at((follow.version)(&state));
    tokio::spawn(async move {
        let mut ticks = tokio::time::interval(every);
        loop {
            ticks.tick().await;
            if settled.moved_and_quiet((follow.version)(&state)) {
                let state = state.clone();
                let pass = move || kroma_perf::job(follow.job, || (follow.pass)(&state));
                let _ = tokio::task::spawn_blocking(pass).await;
            }
        }
    })
}

struct Settled {
    built: u64,
    seen: u64,
}

impl Settled {
    fn at(version: u64) -> Self {
        Self {
            built: version,
            seen: version,
        }
    }

    fn moved_and_quiet(&mut self, version: u64) -> bool {
        let due = version == self.seen && version != self.built;
        if due {
            self.built = version;
        }
        self.seen = version;
        due
    }
}

#[cfg(test)]
mod tests;
