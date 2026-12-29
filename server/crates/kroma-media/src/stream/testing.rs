use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use crate::ByteMeter;

#[derive(Clone, Default)]
pub(super) struct Delivered(Arc<AtomicU64>);

impl Delivered {
    pub(super) fn read(&self) -> u64 {
        self.0.load(Ordering::Relaxed)
    }
}

impl ByteMeter for Delivered {
    fn add(&self, bytes: u64) {
        self.0.fetch_add(bytes, Ordering::Relaxed);
    }
}
