use std::collections::BTreeSet;
use std::sync::{Arc, Mutex, OnceLock, PoisonError};
use std::time::{Duration, Instant};

use kroma_module_wire::Role;
use kroma_wasm_host::{Request, Response};
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use super::reclaim::{Idle, Lifetimes};
use super::{Parked, Pool};

const AT_ONCE: usize = 2;
const PRIMARY_WAIT: Duration = Duration::from_millis(10);

type Work = fn(&Pool, &Request) -> Result<Response, String>;

/// What answers the read routes of a module of one instance while that one is
/// busy: workers of their own, which only these routes reach.
pub(crate) struct Readers {
    routes: OnceLock<BTreeSet<String>>,
    slots: Arc<Semaphore>,
    pub(super) idle: Mutex<Vec<Parked>>,
}

impl Default for Readers {
    fn default() -> Self {
        Self {
            routes: OnceLock::new(),
            slots: Arc::new(Semaphore::new(0)),
            idle: Mutex::default(),
        }
    }
}

impl Readers {
    pub(in crate::component) fn open(&self, routes: &[String]) {
        if routes.is_empty() {
            return;
        }
        if self.routes.set(routes.iter().cloned().collect()).is_ok() {
            self.slots.add_permits(AT_ONCE);
        }
    }

    fn answers(&self, call: &Request) -> bool {
        let path = call.path.split('?').next().unwrap_or_default();
        call.method == "GET"
            && self
                .routes
                .get()
                .is_some_and(|routes| routes.contains(path))
    }

    pub(super) fn reclaim(&self, lifetimes: Lifetimes, now: Instant) {
        self.idle
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .retain(|parked| !Idle::of(parked, now).outlived(lifetimes.worker));
    }

    pub(super) fn close(&self) {
        self.slots.close();
        self.idle
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clear();
    }

    fn take(&self) -> Option<Parked> {
        self.idle
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .pop()
    }

    fn park(&self, parked: Parked) {
        self.idle
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(parked);
    }
}

impl Pool {
    fn read(&self, call: &Request) -> Result<Response, String> {
        let mut parked = match self.readers.take() {
            Some(parked) => parked,
            None => self.instantiate(Role::Worker)?,
        };
        let answer = parked
            .instance
            .handle(call)
            .map_err(|error| self.lost(Role::Worker, &error))?;
        self.readers.park(parked.used(false));
        Ok(answer)
    }

    async fn turn_for(&self, call: &Request) -> Option<(OwnedSemaphorePermit, Work)> {
        let first = self.slots.clone().acquire_owned();
        if !self.readers.answers(call) {
            return Some((first.await.ok()?, Self::call));
        }
        if let Ok(slot) = tokio::time::timeout(PRIMARY_WAIT, first).await {
            return Some((slot.ok()?, Self::call));
        }
        let slot = self.readers.slots.clone().acquire_owned().await.ok()?;
        Some((slot, Self::read))
    }
}

pub(in crate::component) async fn answered(
    pool: &Arc<Pool>,
    call: Request,
) -> Option<Result<Response, String>> {
    let (slot, work) = pool.turn_for(&call).await?;
    let pool = pool.clone();
    tokio::task::spawn_blocking(move || {
        let _slot = slot;
        work(&pool, &call)
    })
    .await
    .ok()
}
