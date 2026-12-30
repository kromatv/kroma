use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use anyhow::Result;

use super::Kept;

const PATIENCE: Patience = Patience {
    while_none_comes_back: Duration::from_millis(10),
    in_all: Duration::from_millis(100),
};
const ALONE: bool = cfg!(target_family = "wasm");

#[derive(Clone, Copy)]
struct Patience {
    while_none_comes_back: Duration,
    in_all: Duration,
}

pub(crate) struct Idle {
    shelf: Mutex<Shelf>,
    came_back: Condvar,
    most: usize,
    alive: Arc<()>,
    patience: Patience,
}

#[derive(Default)]
struct Shelf {
    kept: Vec<Kept>,
    returns: u64,
    opening: usize,
}

struct Opening<'a>(&'a Idle);

impl Idle {
    pub(crate) fn of(most: usize) -> Self {
        Self {
            shelf: Mutex::default(),
            came_back: Condvar::new(),
            most,
            alive: Arc::default(),
            patience: PATIENCE,
        }
    }

    pub(super) fn counted(&self) -> Arc<()> {
        Arc::clone(&self.alive)
    }

    pub(super) fn take_or(&self, open: impl FnOnce() -> Result<Kept>) -> Result<Kept> {
        match self.take() {
            Ok(kept) => Ok(kept),
            Err(_opening) => open(),
        }
    }

    pub(super) fn put(&self, kept: Kept) {
        let mut shelf = self.shelf();
        shelf.returns += 1;
        if shelf.kept.len() < self.most {
            shelf.kept.push(kept);
        }
        drop(shelf);
        self.came_back.notify_one();
    }

    fn take(&self) -> Result<Kept, Opening<'_>> {
        let began = Instant::now();
        let (mut shelf, mut quiet) = (self.shelf(), false);
        loop {
            if let Some(kept) = shelf.kept.pop() {
                return Ok(kept);
            }
            let waited = quiet || began.elapsed() >= self.patience.in_all;
            if self.has_few(shelf.opening) || (waited && shelf.opening == 0) {
                shelf.opening += 1;
                return Err(Opening(self));
            }
            (shelf, quiet) = self.wait_for_one(shelf);
        }
    }

    fn wait_for_one<'a>(&self, shelf: MutexGuard<'a, Shelf>) -> (MutexGuard<'a, Shelf>, bool) {
        let (seen, at_most) = (shelf.returns, self.patience.while_none_comes_back);
        let waited = self
            .came_back
            .wait_timeout_while(shelf, at_most, |now| now.returns == seen);
        let (shelf, waited) = waited.unwrap_or_else(PoisonError::into_inner);
        (shelf, waited.timed_out())
    }

    fn has_few(&self, opening: usize) -> bool {
        ALONE || Arc::strong_count(&self.alive) + opening <= self.most
    }

    fn shelf(&self) -> MutexGuard<'_, Shelf> {
        self.shelf.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl Drop for Opening<'_> {
    fn drop(&mut self) {
        self.0.shelf().opening -= 1;
    }
}

#[cfg(test)]
impl Idle {
    pub(super) fn kept(&self) -> usize {
        self.shelf().kept.len()
    }
}

#[cfg(test)]
mod tests;
