use std::sync::{Arc, Weak};
use std::time::Duration;

use tokio::sync::Notify;

use super::Together;
use crate::domain::together::RoomPhase;
use crate::state::{AppState, SharedState};

const SWEEP_EVERY: Duration = Duration::from_secs(2);

/// Settles what time alone changes in a room, a hold that ran out or a member
/// gone silent: every 2 seconds while a room is open, and not at all while
/// none is, until a room opens and wakes it.
#[derive(Default)]
pub struct Sweeper(Arc<Notify>);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Rest {
    Briefly,
    UntilWoken,
}

impl Sweeper {
    /// Sweeps for as long as `state` lives.
    pub fn spawn_sweep(&self, state: &SharedState) {
        let wake = Arc::clone(&self.0);
        tokio::spawn(sweep(Arc::downgrade(state), wake));
    }

    pub(super) fn wake(&self) {
        self.0.notify_one();
    }
}

async fn sweep(state: Weak<AppState>, wake: Arc<Notify>) {
    while let Some(alive) = state.upgrade() {
        let rest = sweep_once(alive).await;
        rested(&wake, rest).await;
    }
}

async fn rested(wake: &Notify, rest: Rest) {
    match rest {
        Rest::Briefly => tokio::time::sleep(SWEEP_EVERY).await,
        Rest::UntilWoken => wake.notified().await,
    }
}

async fn sweep_once(state: SharedState) -> Rest {
    let open = tokio::task::spawn_blocking(move || {
        Together::of(&state).every_room(|turn| turn.room().phase != RoomPhase::Ended)
    })
    .await;
    match open {
        Ok(Ok(open)) if !open.contains(&true) => Rest::UntilWoken,
        _ => Rest::Briefly,
    }
}

#[cfg(test)]
mod tests;
