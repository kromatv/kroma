use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

use kroma::host::{run_blocking, HostCtx};

use kroma::primitives::now_ms;

use crate::db;
use crate::rqbit::ports;
use crate::{RqbitConfig, RqbitEngine};

const SLOW_START: Duration = Duration::from_secs(30);

use super::gate::{active_proxy_url, vpn_sealed_expected};
use super::{utp, DownloadManager};


#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct LiveStat {
    pub down_bps: u64,
    pub up_bps: u64,
    pub peers: u32,
    pub peers_seen: u32,
}

impl From<&crate::TorrentStatus> for LiveStat {
    fn from(status: &crate::TorrentStatus) -> Self {
        Self {
            down_bps: status.down_bps,
            up_bps: status.up_bps,
            peers: status.peers,
            peers_seen: status.peers_seen,
        }
    }
}

impl DownloadManager {
    /// Brings the engine up unless one already runs. Callers race at boot (the
    /// enable hook and the monitor's first tick), so starts are single-flight.
    pub async fn ensure_rqbit(&self, host: &dyn HostCtx) {
        let _gate = self.engine_gate.lock().await;
        if self.rqbit().is_some() {
            return;
        }
        self.bring_up(host).await;
    }

    /// Replaces the running engine, e.g. after a VPN change. The old helper has
    /// ended before the new one opens the same persistence directory, so a failed
    /// start leaves no engine and the monitor retries. Errors are logged.
    pub async fn restart_rqbit(&self, host: &dyn HostCtx) {
        let _gate = self.engine_gate.lock().await;
        let old = self.rqbit.write().unwrap().take();
        if let Some(old) = old {
            old.shutdown().await;
        }
        self.bring_up(host).await;
    }

    async fn bring_up(&self, host: &dyn HostCtx) {
        let retiring = self.retiring.lock().unwrap().take();
        if let Some(old) = retiring {
            old.shutdown().await;
        }
        if self.turned_off() {
            self.stop_rqbit();
            return;
        }
        let sealed = active_proxy_url(host).is_some();
        if !sealed && vpn_sealed_expected(host) {
            self.defer_start();
            return;
        }
        self.start_deferred.store(false, Ordering::Relaxed);
        let utp = run_blocking(utp::wanted).await.ok().flatten().unwrap_or(false);
        let cfg = self.engine_config(host, sealed, utp);
        match self.start(&cfg).await {
            Ok(engine) => {
                let utp = engine.dials_directly();
                tracing::info!(sealed, utp, api_port = cfg.api_port, "rqbit helper started");
                *self.rqbit.write().unwrap() = Some(engine);
            }
            Err(e) => {
                self.start_failures.fetch_add(1, Ordering::Relaxed);
                ports::rotate(&self.state_dir);
                tracing::warn!(error = %format!("{e:#}"), "rqbit helper start failed");
            }
        }
    }

    fn turned_off(&self) -> bool {
        let Ok(conn) = self.store().get() else {
            return false;
        };
        let embedded = db::get_download_client(&conn, db::EMBEDDED_CLIENT_ID);
        matches!(embedded, Ok(Some(client)) if !client.enabled)
    }

    fn defer_start(&self) {
        if !self.start_deferred.swap(true, Ordering::Relaxed) {
            tracing::warn!(
                "no network is up to carry the peers, and the VPN or the kill switch forbids \
                 going direct; embedded engine start deferred (never runs unsealed)"
            );
        }
    }

    async fn start(&self, cfg: &RqbitConfig) -> anyhow::Result<Arc<RqbitEngine>> {
        *self.starting_since.lock().unwrap() = Some(now_ms());
        let began = std::time::Instant::now();
        let outcome = RqbitEngine::start(cfg).await;
        *self.starting_since.lock().unwrap() = None;
        if began.elapsed() >= SLOW_START {
            tracing::warn!(
                seconds = began.elapsed().as_secs(),
                "the rqbit helper took a long time to restore its session; a torrent with no \
                 cached metadata blocks the restore until the DHT answers for it"
            );
        }
        outcome
    }

    fn engine_config(&self, host: &dyn HostCtx, sealed: bool, utp: bool) -> RqbitConfig {
        let chosen = ports::chosen(&self.state_dir);
        RqbitConfig {
            program: self.helper.clone(),
            session_dir: self.state_dir.join("session"),
            download_dir: self.downloads_dir(),
            work_dir: self.state_dir.join("adding"),
            socks_proxy_url: Some(crate::port::vpn::gateway_placeholder(sealed)),
            sealed,
            utp,
            api_port: chosen.api,
            listen_port: named_port(host).unwrap_or(chosen.peers),
            download_bps: super::bps_setting(host, super::DOWN_KBPS_KEY),
            upload_bps: super::bps_setting(host, super::UP_KBPS_KEY),
        }
    }

    /// How long the engine has been starting, in ms. `None` when it is not.
    pub fn starting_for(&self) -> Option<i64> {
        let since = (*self.starting_since.lock().unwrap())?;
        Some((now_ms() - since).max(0))
    }

    pub fn rqbit(&self) -> Option<Arc<RqbitEngine>> {
        self.rqbit.read().unwrap().clone()
    }

    /// `None` for an external engine: that one is a daemon this process can only
    /// learn about by asking it, which is what the Test button is for.
    pub fn embedded_state(&self, enabled: bool) -> Option<crate::EngineState> {
        if !enabled {
            return Some(crate::EngineState::Stopped);
        }
        Some(if self.rqbit().is_some() {
            crate::EngineState::Ready
        } else {
            crate::EngineState::Starting
        })
    }

    /// What every running download was doing at the monitor's last tick, keyed
    /// by download id. Asks no engine.
    pub fn live_stats(&self) -> std::collections::HashMap<String, LiveStat> {
        self.observed.lock().unwrap().live.clone()
    }

    /// Ends the helper: no download, no seed, no DHT. Idempotent.
    pub fn stop_rqbit(&self) {
        if let Some(engine) = self.rqbit.write().unwrap().take() {
            engine.stop();
            *self.retiring.lock().unwrap() = Some(engine);
            tracing::info!("rqbit helper stopped");
        }
    }

    /// `ensure_rqbit` refuses to come back up until re-enabled, so this survives
    /// restarts.
    pub fn disable_embedded(&self) {
        let mut held = Vec::new();
        if let Ok(conn) = self.core().get() {
            if let Ok(rows) = db::active_downloads(&conn) {
                drop(conn);
                for row in rows {
                    if row.client_id == db::EMBEDDED_CLIENT_ID && row.status != "paused" {
                        let _ = db::set_download_status(self.core(), &row.id, "paused", None);
                        held.push(row.id);
                    }
                }
            }
        }
        *self.paused_by_disable.lock().unwrap() = held;
        self.stop_rqbit();
        tracing::warn!("embedded engine disabled: session stopped, downloads paused");
    }

    /// The caller must have restarted the helper first. A row that had not reached
    /// the engine yet goes back to the queue, where the monitor adds it.
    pub fn resume_after_enable(&self) {
        let held = std::mem::take(&mut *self.paused_by_disable.lock().unwrap());
        for id in held {
            let never_added = self
                .core()
                .get()
                .ok()
                .and_then(|c| db::get_download(&c, &id).ok().flatten())
                .is_some_and(|row| row.never_reached_an_engine());
            let status = if never_added { "queued" } else { "downloading" };
            let _ = db::set_download_status(self.core(), &id, status, None);
        }
    }
}

fn named_port(host: &dyn HostCtx) -> Option<u16> {
    u16::try_from(host.setting_i64("rqbitPort", 0))
        .ok()
        .filter(|port| *port > 0)
}

#[cfg(test)]
mod tests;
