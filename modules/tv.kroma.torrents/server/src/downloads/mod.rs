//! The download manager: the rqbit helper's lifecycle, the grab ledger and the
//! kill-switch gate. Everything here is blocking.

pub mod about;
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
use kroma::db::Pool;
use kroma::host::HostCtx;
use kroma::primitives::now_ms;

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
mod now;
mod prefetch;
mod reseed;
mod supervise;
#[cfg(test)]
pub(crate) mod test_support;
mod throughput;
mod utp;
mod watching;

pub use engine::LiveStat;
pub use gate::active_proxy_url;
pub use now::QueueNow;
pub use throughput::{bps_setting, DOWN_KBPS_KEY, MAX_ACTIVE_KEY, UP_KBPS_KEY};
pub use watching::{Viewing, BROWSING_TOPIC, VIEWING_TOPICS};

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
    shown: now::Shown,
    watching: Mutex<watching::Watching>,
    bandwidth: Mutex<crate::bandwidth::meter::Meter>,
    engine_gate: kroma::tokio::sync::Mutex<()>,
    retiring: Mutex<Option<Arc<RqbitEngine>>>,
    start_failures: AtomicU32,
    start_deferred: AtomicBool,
    announced: Mutex<HashMap<String, Instant>>,
    adding: Mutex<HashSet<String>>,
    helper: String,
    state_dir: PathBuf,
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
    ) -> Self {
        Self::build(host, data_dir, core, store, crate::rqbit::PROGRAM.to_string())
    }

    pub(crate) fn build(
        host: Arc<dyn HostCtx>,
        data_dir: &std::path::Path,
        core: Pool,
        store: Pool,
        helper: String,
    ) -> Self {
        Self {
            rqbit: RwLock::new(None),
            gate_open: AtomicBool::new(true),
            vpn_fail_streak: AtomicU32::new(0),
            vpn_status: Mutex::new(None),
            paused_by_killswitch: Mutex::new(Vec::new()),
            paused_by_disable: Mutex::new(Vec::new()),
            observed: Mutex::default(),
            shown: now::Shown::default(),
            watching: Mutex::default(),
            bandwidth: Mutex::new(crate::bandwidth::meter::Meter::default()),
            engine_gate: kroma::tokio::sync::Mutex::new(()),
            retiring: Mutex::new(None),
            start_failures: AtomicU32::new(0),
            start_deferred: AtomicBool::new(false),
            announced: Mutex::new(HashMap::new()),
            adding: Mutex::new(HashSet::new()),
            helper,
            state_dir: state_dir_under(data_dir),
            host,
            monitor_started: AtomicBool::new(false),
            core,
            store,
        }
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
                folders: Default::default(),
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

    fn downloads_dir(&self) -> PathBuf {
        self.state_dir.join("downloads")
    }
}

fn state_dir_under(data_dir: &std::path::Path) -> PathBuf {
    let shared = data_dir.join(STATE_DIR);
    if std::fs::create_dir_all(&shared).is_ok() {
        return shared;
    }
    let own = data_dir.join("modules").join(kroma::id!()).join(STATE_DIR);
    std::fs::create_dir_all(&own).ok();
    own
}

pub use crate::points::torrents::GrabSpec;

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
