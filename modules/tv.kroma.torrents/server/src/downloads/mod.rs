//! The download manager: the rqbit helper's lifecycle, the grab ledger and the
//! kill-switch gate. Everything here is blocking.

pub mod monitor;

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Instant;

use crate::RqbitEngine;
use anyhow::Result;

use crate::db::{self, DownloadClientRow, DownloadRow};

use crate::VpnStatusView;
use kroma_module_sdk::db::Pool;
use kroma_module_sdk::host::HostCtx;
use kroma_module_sdk::primitives::now_ms;

mod bandwidth;
mod claim;
mod clients;
mod contents;
mod drops;
mod engine;
#[cfg(test)]
pub(crate) mod fake_engine;
mod fetch;
mod gate;
mod grab;
mod ledger;
pub mod matching;
mod prefetch;
mod reseed;
mod supervise;
#[cfg(test)]
pub(crate) mod test_support;
mod throughput;

pub use engine::LiveStat;
pub use gate::active_proxy_url;
pub use throughput::{bps_setting, DOWN_KBPS_KEY, MAX_ACTIVE_KEY, UP_KBPS_KEY};

use fetch::fetch_torrent_file;

pub const LABEL: &str = "kroma";

const STATE_DIR: &str = "torrents";

pub struct DownloadManager {
    rqbit: RwLock<Option<Arc<RqbitEngine>>>,
    gate_open: AtomicBool,
    vpn_fail_streak: AtomicU32,
    vpn_status: Mutex<Option<VpnStatusView>>,
    paused_by_killswitch: Mutex<Vec<String>>,
    paused_by_disable: Mutex<Vec<String>>,
    observed: Mutex<throughput::Observed>,
    bandwidth: Mutex<crate::bandwidth::meter::Meter>,
    starting_since: Mutex<Option<i64>>,
    engine_gate: tokio::sync::Mutex<()>,
    retiring: Mutex<Option<Arc<RqbitEngine>>>,
    start_failures: AtomicU32,
    start_deferred: AtomicBool,
    announced: Mutex<HashMap<String, Instant>>,
    adding: Mutex<HashSet<String>>,
    helper: String,
    state_dir: PathBuf,
    downloads_dir: PathBuf,
    host: Arc<dyn HostCtx>,
    monitor_started: AtomicBool,
    core: Pool,
    store: Pool,
}

impl DownloadManager {
    pub fn new(
        host: Arc<dyn HostCtx>,
        data_dir: &std::path::Path,
        core: Pool,
        store: Pool,
    ) -> Arc<Self> {
        Self::build(host, data_dir, core, store, crate::rqbit::PROGRAM.to_string())
    }

    pub(crate) fn build(
        host: Arc<dyn HostCtx>,
        data_dir: &std::path::Path,
        core: Pool,
        store: Pool,
        helper: String,
    ) -> Arc<Self> {
        let state_dir = state_dir_under(data_dir);
        Arc::new(Self {
            rqbit: RwLock::new(None),
            gate_open: AtomicBool::new(true),
            vpn_fail_streak: AtomicU32::new(0),
            vpn_status: Mutex::new(None),
            paused_by_killswitch: Mutex::new(Vec::new()),
            paused_by_disable: Mutex::new(Vec::new()),
            observed: Mutex::default(),
            bandwidth: Mutex::new(crate::bandwidth::meter::Meter::default()),
            starting_since: Mutex::new(None),
            engine_gate: tokio::sync::Mutex::new(()),
            retiring: Mutex::new(None),
            start_failures: AtomicU32::new(0),
            start_deferred: AtomicBool::new(false),
            announced: Mutex::new(HashMap::new()),
            adding: Mutex::new(HashSet::new()),
            helper,
            downloads_dir: state_dir.join("downloads"),
            state_dir,
            host,
            monitor_started: AtomicBool::new(false),
            core,
            store,
        })
    }

    /// The shared ledger this module writes its `downloads` rows into.
    pub fn core(&self) -> &Pool {
        &self.core
    }

    /// This module's own database: the download clients and their credentials.
    pub fn store(&self) -> &Pool {
        &self.store
    }

    /// Idempotent.
    pub fn seed_embedded_client(&self) {
        let _ = db::insert_download_client(
            self.store(),
            &DownloadClientRow {
                id: db::EMBEDDED_CLIENT_ID.to_string(),
                kind: "rqbit".into(),
                name: "Moteur intégré".into(),
                url: String::new(),
                username: String::new(),
                password: String::new(),
                settings: Default::default(),
                enabled: true,
                priority: 100,
                created_at: now_ms(),
            },
        );
    }

    /// At most once per process; the loop self-idles while the module is off.
    pub fn ensure_monitor(self: &Arc<Self>, host: Arc<dyn HostCtx>) {
        if self.monitor_started.swap(true, Ordering::SeqCst) {
            return;
        }
        self.spawn_monitor(host);
    }

    /// Metadata only, no download: the admin selects files before grabbing.
    pub fn list_files(
        &self,
        host: &dyn HostCtx,
        magnet_or_url: &str,
    ) -> Result<Vec<crate::TorrentFileEntry>> {
        let client = self.client_for(crate::engine::TORRENT)?;
        let cached = self.cached_metadata(magnet_or_url);
        let fetched: Option<Vec<u8>> = match cached {
            Some(_) => None,
            None => (client.kind == "rqbit" && magnet_or_url.starts_with("http"))
                .then(|| fetch_torrent_file(host, magnet_or_url))
                .transpose()?,
        };
        let bytes = cached.as_deref().or(fetched.as_deref());
        self.engine_for(&client)?.list_files(magnet_or_url, bytes)
    }

    /// This torrent's metadata, if we already hold it: an operator's uploaded
    /// `.torrent`, or the copy the engine cached when it first resolved one.
    /// `None` means it has to be found on the network.
    pub fn cached_metadata(&self, magnet_or_url: &str) -> Option<Vec<u8>> {
        let hash = crate::engine::magnet_info_hash(magnet_or_url)?;
        crate::torrent_file::stored_bytes(&self.state_dir, Some(&hash)).or_else(|| {
            std::fs::read(self.state_dir.join("session").join(format!("{hash}.torrent")))
                .ok()
                .filter(|bytes| !bytes.is_empty())
        })
    }
}

fn state_dir_under(data_dir: &std::path::Path) -> PathBuf {
    let shared = data_dir.join(STATE_DIR);
    if std::fs::create_dir_all(&shared).is_ok() {
        return shared;
    }
    let own = data_dir.join("modules").join(crate::MODULE_ID).join(STATE_DIR);
    std::fs::create_dir_all(&own).ok();
    own
}

/// Everything needed to grab a torrent + import it.
/// `upgrade` means the grab replaces media already on disk, so the import takes
/// the destination and clears what it superseded instead of landing beside it.
///
/// Tolerant, because it arrives over the `download-grab` point from a separately
/// released module: a field that consumer does not send has to default, or an
/// older peer's spec would be a 422 rather than a grab.
#[derive(Debug, Clone, Default, serde::Serialize, serde::Deserialize)]
#[serde(default)]
pub struct GrabSpec {
    pub magnet_or_url: String,
    pub protocol: String,
    pub kind: String,
    #[serde(with = "crate::zero_as_none")]
    pub tmdb_id: Option<u64>,
    pub title: Option<String>,
    pub year: Option<u32>,
    pub season: Option<u32>,
    pub episodes: Option<Vec<u32>>,
    pub release_title: String,
    pub indexer_id: Option<String>,
    pub size_bytes: Option<u64>,
    pub score: Option<i32>,
    pub score_breakdown: Option<String>,
    pub request_id: Option<String>,
    pub wanted_ids: Vec<String>,
    pub only_files: Option<Vec<usize>>,
    pub details_url: Option<String>,
    pub upgrade: bool,
}

/// The `download-db` provider: the ledger reads the import pass makes over the
/// port bridge.
pub struct DownloadDb(Pool);

impl DownloadDb {
    pub fn new(core: Pool) -> Self {
        Self(core)
    }

    pub fn get(&self, id: &str) -> Result<Option<DownloadRow>> {
        let conn = self.0.get()?;
        Ok(db::get_download(&conn, id)?)
    }

    /// Rows the engine finished but nothing has imported yet.
    pub fn completed(&self) -> Result<Vec<DownloadRow>> {
        let conn = self.0.get()?;
        Ok(db::completed_downloads(&conn)?)
    }

    pub fn mark_imported(&self, id: &str, paths: &[String], now_ms: i64) -> Result<()> {
        db::mark_download_imported(&self.0, id, paths, now_ms)
    }

    /// Move a row to `status`, with the reason when it failed. `false` when no row
    /// has that id.
    pub fn set_status(&self, id: &str, status: &str, error: Option<&str>) -> Result<bool> {
        db::set_download_status(&self.0, id, status, error)
    }
}
