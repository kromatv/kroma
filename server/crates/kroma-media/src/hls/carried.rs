use std::collections::BTreeMap;
use std::sync::{Mutex, OnceLock, PoisonError};

use super::covered::Answer;
use super::delay::{Delays, delayed, undelayed};
use super::leading::opened;
use super::naming::INIT;
use super::params::{Config, Sets};
use super::restate::{carried, restated};
use super::retime::retimed;
use super::shelf::Shelf;

const LOOK_BACK: u64 = 9;

/// The files of one shelf, and what each of its segments leaves
/// for the next.
pub(super) struct Carried {
    pub(super) shelf: Shelf,
    config: OnceLock<Option<Config>>,
    delays: OnceLock<Delays>,
    after: Mutex<BTreeMap<u64, Sets>>,
}

impl Carried {
    pub(super) fn on(shelf: Shelf) -> Self {
        Self {
            shelf,
            config: OnceLock::new(),
            delays: OnceLock::new(),
            after: Mutex::default(),
        }
    }

    fn remember(&self, idx: u64, sets: Sets) {
        let mut after = self.after.lock().unwrap_or_else(PoisonError::into_inner);
        after.insert(idx, sets);
    }

    fn nearest(&self, idx: u64) -> (u64, Sets) {
        let floor = idx.saturating_sub(LOOK_BACK);
        let after = self.after.lock().ok();
        after
            .as_ref()
            .and_then(|after| after.range(floor..idx).next_back())
            .map_or((floor, Sets::default()), |(seen, sets)| {
                (seen + 1, sets.clone())
            })
    }

    pub(super) async fn served(
        &self,
        segment: Vec<u8>,
        idx: Option<u64>,
        answer: Option<&Answer>,
    ) -> Vec<u8> {
        let Some(idx) = idx else {
            return undelayed(segment);
        };
        let segment = opened(segment, Some(idx), answer);
        let segment = self.restated(segment, idx).await;
        let segment = delayed(segment, &self.delays().await);
        retimed(segment, answer.map(|answer| &answer.shift))
    }

    async fn delays(&self) -> Delays {
        if let Some(delays) = self.delays.get() {
            return delays.clone();
        }
        let Some(init) = self.shelf.read(INIT).await else {
            return Delays::default();
        };
        self.delays.get_or_init(|| Delays::read(&init)).clone()
    }

    async fn restated(&self, segment: Vec<u8>, idx: u64) -> Vec<u8> {
        let Some(config) = self.config().await else {
            return segment;
        };
        let before = self.carried_into(idx, config).await;
        let (segment, after) = restated(segment, config, &before);
        self.remember(idx, after);
        segment
    }

    async fn config(&self) -> Option<&Config> {
        if let Some(config) = self.config.get() {
            return config.as_ref();
        }
        let init = self.shelf.read(INIT).await?;
        self.config.get_or_init(|| Config::read(&init)).as_ref()
    }

    async fn carried_into(&self, idx: u64, config: &Config) -> Sets {
        let (from, mut sets) = self.nearest(idx);
        if from < idx && !self.shelf.leans_back(idx).await {
            return sets;
        }
        for seen in from..idx {
            let Some(segment) = self.shelf.pictures(seen).await else {
                break;
            };
            sets = carried(&segment, config, sets);
            self.remember(seen, sets.clone());
        }
        sets
    }
}

#[cfg(test)]
mod tests;
