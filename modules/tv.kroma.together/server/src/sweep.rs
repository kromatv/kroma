use std::sync::Arc;
use std::time::Duration;

use kroma::points::RoomPhase;
use kroma::tokio::sync::Notify;
use kroma::Ctx;

use crate::rooms;

const SWEEP_EVERY: Duration = Duration::from_secs(2);

/// What wakes the sweep when a room opens, so it sleeps while there is none.
#[derive(Default)]
pub(crate) struct Sweeper(Notify);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Rest {
    Briefly,
    UntilWoken,
}

impl Sweeper {
    pub(crate) fn wake(&self) {
        self.0.notify_one();
    }

    async fn rest(&self, rest: Rest) {
        match rest {
            Rest::Briefly => kroma::tokio::time::sleep(SWEEP_EVERY).await,
            Rest::UntilWoken => self.0.notified().await,
        }
    }
}

/// Settles, every couple of seconds while a room is open, what time alone
/// changes in it: a hold that ran out, a member gone silent.
pub(crate) async fn sweep(ctx: Ctx, sweeper: Arc<Sweeper>) {
    loop {
        sweeper.rest(sweep_once(&ctx).await).await;
    }
}

async fn sweep_once(ctx: &Ctx) -> Rest {
    let open = rooms::every_room(ctx, |turn| turn.room().phase != RoomPhase::Ended).await;
    match open {
        Ok(open) if !open.contains(&true) => Rest::UntilWoken,
        _ => Rest::Briefly,
    }
}

#[cfg(test)]
mod tests;
