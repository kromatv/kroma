use std::collections::BTreeMap;
use std::sync::{Mutex, OnceLock};

use super::covered::Answer;
use super::leading::opened;
use super::naming::seg_name;
use super::params::{Config, Sets};
use super::restate::{carried, restated};
use super::retime::retimed;
use super::session::Session;

const LOOK_BACK: u64 = 3;

#[derive(Default)]
pub(super) struct Carried {
    config: OnceLock<Option<Config>>,
    after: Mutex<BTreeMap<u64, Sets>>,
}

impl Carried {
    fn remember(&self, idx: u64, sets: Sets) {
        if let Ok(mut after) = self.after.lock() {
            after.insert(idx, sets);
        }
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
}

impl Session {
    pub(super) async fn served(
        &self,
        segment: Vec<u8>,
        idx: Option<u64>,
        answer: Option<&Answer>,
    ) -> Vec<u8> {
        let segment = opened(segment, idx, answer);
        let segment = match idx {
            Some(idx) => self.restated(segment, idx).await,
            None => segment,
        };
        retimed(segment, idx.and(answer.map(|answer| &answer.shift)))
    }

    async fn restated(&self, segment: Vec<u8>, idx: u64) -> Vec<u8> {
        let Some(config) = self.config().await else {
            return segment;
        };
        let before = self.carried_into(idx, config).await;
        let (segment, after) = restated(segment, config, &before);
        self.carried.remember(idx, after);
        segment
    }

    async fn config(&self) -> Option<&Config> {
        if let Some(config) = self.carried.config.get() {
            return config.as_ref();
        }
        let init = tokio::fs::read(self.dir.join("init.mp4")).await.ok()?;
        self.carried
            .config
            .get_or_init(|| Config::read(&init))
            .as_ref()
    }

    async fn carried_into(&self, idx: u64, config: &Config) -> Sets {
        let (from, mut sets) = self.carried.nearest(idx);
        for seen in from..idx {
            let Ok(segment) = tokio::fs::read(self.dir.join(seg_name(seen))).await else {
                break;
            };
            sets = carried(&segment, config, sets);
            self.carried.remember(seen, sets.clone());
        }
        sets
    }
}

#[cfg(test)]
mod tests;
