use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, PoisonError, RwLock};

#[cfg(not(target_family = "wasm"))]
use anyhow::{Context, Result};
#[cfg(not(target_family = "wasm"))]
use rusqlite::Connection;

/// A count that moves whenever a row of the tables it watches changes, from
/// [`PoolInner::watch`](super::PoolInner::watch). Equal readings taken before
/// and after a read of those tables mean nothing was written to them between.
#[derive(Debug, Clone, Default)]
pub struct Generation(Arc<AtomicU64>);

impl Generation {
    pub fn current(&self) -> u64 {
        self.0.load(Ordering::SeqCst)
    }

    fn bump(&self) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }
}

#[cfg_attr(target_family = "wasm", allow(dead_code))]
struct Watch {
    tables: Vec<String>,
    generation: Generation,
}

impl Watch {
    #[cfg(not(target_family = "wasm"))]
    fn covers(&self, table: &str) -> bool {
        self.tables
            .iter()
            .any(|watched| watched.eq_ignore_ascii_case(table))
    }
}

#[derive(Default)]
pub(crate) struct Watches(RwLock<Vec<Watch>>);

impl Watches {
    #[cfg_attr(target_family = "wasm", allow(dead_code))]
    pub(crate) fn add(&self, tables: &[&str]) -> Generation {
        let generation = Generation::default();
        let watch = Watch {
            tables: tables.iter().map(ToString::to_string).collect(),
            generation: generation.clone(),
        };
        self.0
            .write()
            .unwrap_or_else(PoisonError::into_inner)
            .push(watch);
        generation
    }

    #[cfg(not(target_family = "wasm"))]
    pub(crate) fn hook(
        self: &Arc<Self>,
        conn: &mut Connection,
        touched: Arc<AtomicU64>,
    ) -> Result<()> {
        let watches = Arc::clone(self);
        let hook = move |_: rusqlite::hooks::Action, _: &str, table: &str, _: i64| {
            touched.fetch_or(watches.saw(table), Ordering::SeqCst);
        };
        conn.update_hook(Some(hook))
            .context("install the write watch")
    }

    #[cfg(not(target_family = "wasm"))]
    fn saw(&self, table: &str) -> u64 {
        let watches = self.0.read().unwrap_or_else(PoisonError::into_inner);
        let mut touched = 0;
        for (at, watch) in watches.iter().enumerate() {
            if watch.covers(table) {
                watch.generation.bump();
                touched |= bit(at);
            }
        }
        touched
    }

    pub(crate) fn returned(&self, touched: &AtomicU64) {
        let touched = touched.swap(0, Ordering::SeqCst);
        if touched == 0 {
            return;
        }
        let watches = self.0.read().unwrap_or_else(PoisonError::into_inner);
        for (at, watch) in watches.iter().enumerate() {
            if touched & bit(at) != 0 {
                watch.generation.bump();
            }
        }
    }
}

fn bit(at: usize) -> u64 {
    1 << at.min(63)
}
