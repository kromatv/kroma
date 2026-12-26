//! What the queue's page shows beside the ledger: live speeds, the tunnel, the
//! engine. The instance that runs the engine keeps it in the module's own
//! database, so another one draws the page while this one works.

use std::collections::HashMap;
use std::sync::Mutex;

use kroma::host::HostCtx;
use kroma::primitives::now_ms;
use serde::{Deserialize, Serialize};

use crate::{EngineState, SpeedSample, VpnStatusView, db};

use super::{DownloadManager, LiveStat};

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct QueueNow {
    pub live: HashMap<String, LiveStat>,
    pub history: Vec<SpeedSample>,
    pub vpn: Option<VpnStatusView>,
    /// The name of each configured indexer, by its id.
    pub indexers: HashMap<String, String>,
    pub engine_ready: bool,
    pub starting_since: Option<i64>,
}

impl QueueNow {
    pub fn embedded_state(&self, enabled: bool) -> EngineState {
        match (enabled, self.engine_ready) {
            (false, _) => EngineState::Stopped,
            (true, true) => EngineState::Ready,
            (true, false) => EngineState::Starting,
        }
    }

    /// How long the engine has been starting, in ms. `None` when it is not.
    pub fn starting_for(&self) -> Option<i64> {
        Some((now_ms() - self.starting_since?).max(0))
    }
}

#[derive(Default)]
pub(super) struct Shown {
    pub(super) starting_since: Mutex<Option<i64>>,
    indexers: Mutex<HashMap<String, String>>,
    kept: Mutex<Option<QueueNow>>,
}

impl DownloadManager {
    pub(super) fn now(&self) -> QueueNow {
        QueueNow {
            live: self.live_stats(),
            history: self.speed_history(),
            vpn: self.vpn_status(),
            indexers: self.shown.indexers.lock().unwrap().clone(),
            engine_ready: self.rqbit().is_some(),
            starting_since: *self.shown.starting_since.lock().unwrap(),
        }
    }

    pub(super) fn keep_now(&self) {
        let now = self.now();
        let mut kept = self.shown.kept.lock().unwrap();
        if kept.as_ref() == Some(&now) {
            return;
        }
        match db::keep_queue_now(self.store(), &now) {
            Ok(()) => *kept = Some(now),
            Err(e) => {
                tracing::warn!(error = %format!("{e:#}"), "what the queue shows was not kept")
            }
        }
    }

    pub(super) fn name_the_indexers(&self, host: &dyn HostCtx) {
        if let Some(listed) = crate::port::indexers::names(host) {
            *self.shown.indexers.lock().unwrap() = listed
                .into_iter()
                .map(|indexer| (indexer.id, indexer.name))
                .collect();
        }
    }
}

#[cfg(test)]
mod tests;
