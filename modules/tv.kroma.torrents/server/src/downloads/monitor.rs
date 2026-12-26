//! The downloads monitor: a resident tokio task. Each tick watches the helper, polls
//! the engines, mirrors progress into the ledger, publishes `download.progress`
//! frames, and flips finished torrents to `completed`.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use crate::db;
use kroma::host::{run_blocking, Event, HostCtx};
use serde_json::json;

use super::{utp, DownloadManager, LiveStat};

pub(super) mod missing;
mod notice;
mod poll;
mod status;

const ACTIVE_TICK: Duration = Duration::from_secs(5);
const IDLE_TICK: Duration = Duration::from_secs(30);
const VPN_CHECK_EVERY: Duration = Duration::from_secs(60);
const RESEED_EVERY: Duration = Duration::from_secs(30);

impl DownloadManager {
    /// Spawn the resident monitor. Call once.
    pub fn spawn_monitor(self: &Arc<Self>, host: Arc<dyn HostCtx>) {
        let manager = self.clone();
        kroma::tokio::spawn(async move { manager.monitor_loop(host).await });
    }

    async fn monitor_loop(self: Arc<Self>, host: Arc<dyn HostCtx>) {
        let mut last_vpn_check = std::time::Instant::now() - VPN_CHECK_EVERY;
        let mut last_reseed = std::time::Instant::now();
        let mut last_start_try: Option<std::time::Instant> = None;
        loop {
            if !host.module_enabled(kroma::id!()) {
                kroma::tokio::time::sleep(IDLE_TICK).await;
                continue;
            }
            self.watch_helper();
            if self.helper_on_the_wrong_side(&*host) {
                self.restart_rqbit(&*host).await;
            }
            let start_due = last_start_try.is_none_or(|at| at.elapsed() >= self.start_retry());
            if self.awaiting_engine() && start_due {
                last_start_try = Some(std::time::Instant::now());
                self.ensure_rqbit(&*host).await;
            }
            let vpn_due = last_vpn_check.elapsed() >= VPN_CHECK_EVERY;
            if vpn_due {
                last_vpn_check = std::time::Instant::now();
            }
            let reseed_due = last_reseed.elapsed() >= RESEED_EVERY;
            if reseed_due {
                last_reseed = std::time::Instant::now();
            }
            let had_active = run_blocking({
                let manager = self.clone();
                let host = host.clone();
                move || manager.poll_once(&*host, vpn_due, reseed_due)
            })
            .await
            .unwrap_or(false);
            let fast = had_active || self.awaiting_engine();
            kroma::tokio::time::sleep(if fast { ACTIVE_TICK } else { IDLE_TICK }).await;
        }
    }

    fn awaiting_engine(&self) -> bool {
        self.rqbit().is_none()
    }

    pub(super) fn poll_once(&self, host: &dyn HostCtx, vpn_due: bool, reseed_due: bool) -> bool {
        if vpn_due {
            let _ = self.vpn_check(host);
            self.follow_the_utp_setting(utp::wanted());
            self.name_the_indexers(host);
        }
        if reseed_due {
            self.reseed_stalled();
        }
        let had_active = self.tick(host);
        self.sample_bandwidth(host);
        self.retry_deferred_drops();
        self.keep_now();
        had_active
    }

    fn tick(&self, host: &dyn HostCtx) -> bool {
        let rows = match self
            .core()
            .get()
            .and_then(|c| Ok(db::active_downloads(&c)?))
        {
            Ok(rows) => rows,
            Err(e) => {
                tracing::warn!(error = %format!("{e:#}"), "downloads monitor: ledger read failed");
                return false;
            }
        };
        let polled = self.poll_rows(host, &rows);
        self.observe(polled.live, &rows);
        if rows.is_empty() {
            return false;
        }
        self.link_unresolved(host, &rows);
        self.sample_throughput(host, &rows);
        self.apply_rate_limits(host);
        self.fill_free_slots(host);

        if polled.completed_any {
            host.trigger_job("acquisition.import", "download-complete");
        }
        true
    }

    fn observe(&self, live: HashMap<String, LiveStat>, rows: &[db::DownloadRow]) {
        let mut observed = self.observed.lock().unwrap();
        observed.live = live;
        observed.missing.keep_only(rows);
    }

    // One row per tick: a provider lookup is a network call, and a queue that
    // arrived unlinked all at once must not become a burst of them.
    fn link_unresolved(&self, host: &dyn HostCtx, rows: &[db::DownloadRow]) {
        let Some(row) = rows
            .iter()
            .find(|row| row.tmdb_id.is_none() && row.match_source.is_none())
        else {
            return;
        };
        self.auto_link(host, &row.id);
    }

    fn sample_throughput(&self, host: &dyn HostCtx, rows: &[db::DownloadRow]) {
        let live = self.live_stats();
        let (down, up, peers) = rows.iter().fold((0, 0, 0), |(down, up, peers), row| {
            let stat = live.get(&row.id).copied().unwrap_or_default();
            (down + stat.down_bps, up + stat.up_bps, peers + stat.peers)
        });
        let running = rows
            .iter()
            .filter(|row| matches!(row.status.as_str(), "downloading" | "seeding"))
            .count() as u32;
        self.record_speed(down, up, running, peers);
        host.publish(Event::new(
            "downloads.stats",
            json!({
                "downBps": down,
                "upBps": up,
                "active": running,
                "peers": peers,
            }),
        ));
    }

    fn fill_free_slots(&self, host: &dyn HostCtx) {
        for row in self.claim_free_slots(host) {
            tracing::info!(release = %row.release_title, "queue slot free; starting held download");
            self.activate(host, &row);
        }
    }
}
