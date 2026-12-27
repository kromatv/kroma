//! The embedded BitTorrent engine: the upstream `rqbit` server as a helper program
//! the host starts, driven over its HTTP API so the sync [`DownloadClient`] trait
//! can use it. Torrents are identified by their info-hash hex, stable across
//! restarts, and rqbit's own persistence carries them over a restart of the module.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use anyhow::{Context, Result, anyhow, bail};
use kroma::host::process::{self, Child, Command};
use kroma::host::run_blocking;
use kroma::http::egress::BLOCKED;

use crate::DownloadClient;

mod adding;
mod api;
mod client;
mod command;
pub(crate) mod ports;
mod rate_limits;
mod retries;
mod snapshot;
#[cfg(test)]
pub(crate) mod test_support;
mod wire;

use adding::Adding;
pub use adding::StillAdding;
use api::Api;
pub use retries::LookingAgain;
use retries::Retries;

pub const PROGRAM: &str = "rqbit";

const START_DEADLINE: Duration = Duration::from_secs(300);
const FIRST_PROBE_PAUSE: Duration = Duration::from_millis(100);
const LONGEST_PROBE_PAUSE: Duration = Duration::from_secs(2);
const STOP_GRACE: Duration = Duration::from_secs(6);
const STOP_POLL: Duration = Duration::from_millis(100);
const OUTPUT_TAIL_BYTES: u32 = 4096;

#[derive(Debug, Clone, Default)]
pub struct RqbitConfig {
    pub program: String,
    pub session_dir: PathBuf,
    pub download_dir: PathBuf,
    pub work_dir: PathBuf,
    pub socks_proxy_url: Option<String>,
    pub sealed: bool,
    pub utp: bool,
    pub api_port: u16,
    pub listen_port: u16,
    pub download_bps: Option<u32>,
    pub upload_bps: Option<u32>,
}

pub struct RqbitEngine {
    child: Child,
    api: Api,
    adding: Adding,
    retries: Retries,
    started: Instant,
    sealed: bool,
    dials_directly: bool,
    outdated: AtomicBool,
    socks_proxy: Option<String>,
    version: String,
    peer_id: [u8; 20],
    snapshot: Mutex<Option<snapshot::Snapshot>>,
    files: Mutex<HashMap<String, Vec<String>>>,
    limits: Mutex<(Option<u32>, Option<u32>)>,
}

fn fresh_peer_id() -> [u8; 20] {
    let mut id = *b"-rQ9100-000000000000";
    let random = kroma::primitives::random_token();
    id[8..].copy_from_slice(&random.as_bytes()[..12]);
    id
}

fn prepared_dirs(download_dir: &Path, session_dir: &Path) -> usize {
    std::fs::create_dir_all(download_dir).ok();
    std::fs::create_dir_all(session_dir).ok();
    crate::rqbit_session::prune_unrestorable(session_dir).unwrap_or_else(|error| {
        tracing::warn!(%error, "could not rewrite the engine's session store; leaving it alone");
        0
    })
}

fn wanted_limits(download_bps: Option<u32>, upload_bps: Option<u32>) -> (Option<u32>, Option<u32>) {
    (
        download_bps.filter(|bps| *bps > 0),
        upload_bps.filter(|bps| *bps > 0),
    )
}

impl RqbitEngine {
    /// Fetch the helper if it is not here yet, start it, and wait for its API. A
    /// session that takes a while to restore only makes this wait: other work
    /// runs in the meantime.
    pub async fn start(cfg: &RqbitConfig) -> Result<Arc<RqbitEngine>> {
        let (downloads, session) = (cfg.download_dir.clone(), cfg.session_dir.clone());
        let dropped = run_blocking(move || prepared_dirs(&downloads, &session))
            .await
            .map_err(|error| anyhow!("{error}"))?;
        if dropped > 0 {
            tracing::info!(
                dropped,
                "dropped persisted torrents with no metadata on disk; the ledger re-adds them"
            );
        }
        let program = cfg.program.clone();
        run_blocking(move || process::ensure(&program))
            .await
            .map_err(|error| anyhow!("{error}"))?
            .map_err(|reason| anyhow!(reason))
            .context("fetch the rqbit helper")?;

        let password = kroma::primitives::random_token();
        let mut helper = Command::new(cfg.program.clone())
            .args(command::arguments(cfg))
            .env(api::AUTH_ENV, api::user_pass(&password));
        for (name, value) in command::environment(cfg) {
            helper = helper.env(name, value);
        }
        let child = helper
            .spawn()
            .map_err(|reason| anyhow!(reason))
            .context("start rqbit")?;
        let api = Api::new(cfg.api_port, &password);
        let version = match until_answering(&child, &api).await {
            Ok(version) => version,
            Err(error) => {
                child.kill();
                return Err(error);
            }
        };
        Ok(Self::attached(child, api, version, cfg))
    }

    fn attached(child: Child, api: Api, version: String, cfg: &RqbitConfig) -> Arc<Self> {
        Arc::new(Self {
            child,
            adding: Adding::new(api.clone(), cfg.work_dir.clone()),
            retries: Retries::new(&retries::WAITS),
            api,
            started: Instant::now(),
            sealed: cfg.sealed,
            dials_directly: command::dials_directly(cfg),
            outdated: AtomicBool::new(false),
            socks_proxy: cfg.socks_proxy_url.clone(),
            version,
            peer_id: fresh_peer_id(),
            snapshot: Mutex::new(None),
            files: Mutex::new(HashMap::new()),
            limits: Mutex::new(wanted_limits(cfg.download_bps, cfg.upload_bps)),
        })
    }

    /// Whether the session dials through the VPN, with every other peer source off.
    pub fn is_sealed(&self) -> bool {
        self.sealed
    }

    /// Whether the session reaches peers from the host, over TCP and uTP, rather
    /// than through the gateway.
    pub fn dials_directly(&self) -> bool {
        self.dials_directly
    }

    /// Ask for this helper to be replaced, since what it was started with changed.
    pub fn mark_outdated(&self) {
        self.outdated.store(true, Ordering::Relaxed);
    }

    /// Whether [`Self::mark_outdated`] was called.
    pub fn is_outdated(&self) -> bool {
        self.outdated.load(Ordering::Relaxed)
    }

    /// The exit code once the helper has ended on its own.
    pub fn exited(&self) -> Option<i32> {
        self.child.try_wait().unwrap_or(Some(-1))
    }

    /// How long this helper has been up.
    pub fn uptime(&self) -> Duration {
        self.started.elapsed()
    }

    /// What the helper last said about itself, with no credential in it.
    pub fn last_words(&self) -> String {
        output_tail(&self.child)
    }

    /// Peers from our own announce through the VPN, for a `.torrent` or else a
    /// magnet, on the `turn`th try for it. Empty unless sealed, where the
    /// session's trackers run.
    pub fn proxied_peers(
        &self,
        torrent_bytes: Option<&[u8]>,
        magnet: &str,
        turn: usize,
    ) -> Vec<SocketAddr> {
        let Some(proxy) = self.socks_proxy.as_deref().filter(|_| self.sealed) else {
            return Vec::new();
        };
        let announce = crate::announce::Announce {
            proxy,
            peer_id: &self.peer_id,
            turn,
        };
        match torrent_bytes {
            Some(bytes) => announce.of_torrent(bytes),
            None => announce.of_magnet(magnet),
        }
    }

    /// Ask the helper to end and drop what it was doing, without waiting. A
    /// replacement must use [`Self::shutdown`] instead: both would write the same
    /// persistence directory.
    pub fn stop(&self) {
        self.adding.cancel_all();
        self.child.terminate();
    }

    /// End the helper and wait until it has, so the next one can open the same
    /// persistence directory and port.
    pub async fn shutdown(&self) {
        self.stop();
        let deadline = Instant::now() + STOP_GRACE;
        while Instant::now() < deadline {
            if self.exited().is_some() {
                return;
            }
            kroma::tokio::time::sleep(STOP_POLL).await;
        }
        self.child.kill();
    }

    pub fn client(self: &Arc<Self>) -> Box<dyn DownloadClient> {
        Box::new(client::RqbitClient {
            engine: self.clone(),
        })
    }

    /// Drop a magnet still being added, and the torrent if it just landed. The
    /// row that asked for it has gone or been paused.
    pub fn cancel_add(&self, link: &str) {
        self.adding.cancel(link);
        self.retries.forget(link);
    }

    /// Hand a stalled torrent peers from our own proxied tracker announce.
    pub fn add_peers(&self, client_ref: &str, peers: &[SocketAddr]) -> Result<usize> {
        self.api.add_peers(client_ref, peers)
    }
}

async fn until_answering(child: &Child, api: &Api) -> Result<String> {
    let deadline = Instant::now() + START_DEADLINE;
    let mut pause = FIRST_PROBE_PAUSE;
    loop {
        if let Some(code) = child.try_wait().map_err(|reason| anyhow!(reason))? {
            bail!(
                "rqbit exited with code {code} before it answered: {}",
                output_tail(child)
            );
        }
        let probe = api.clone();
        let answer = run_blocking(move || probe.version())
            .await
            .map_err(|error| anyhow!("{error}"))?;
        match answer {
            Ok(version) => return Ok(version),
            Err(error) if format!("{error:#}").contains(BLOCKED) => {
                return Err(error.context("the network rules refuse this module its own engine"));
            }
            Err(_) if Instant::now() >= deadline => {
                bail!("rqbit did not answer within {START_DEADLINE:?}");
            }
            Err(_) => {}
        }
        kroma::tokio::time::sleep(pause).await;
        pause = (pause * 2).min(LONGEST_PROBE_PAUSE);
    }
}

fn output_tail(child: &Child) -> String {
    let stderr = child.read_stderr(OUTPUT_TAIL_BYTES);
    let stdout = child.read_stdout(OUTPUT_TAIL_BYTES);
    let text =
        String::from_utf8_lossy(if stderr.is_empty() { &stdout } else { &stderr }).into_owned();
    text.lines()
        .filter(|line| !line.contains("socks5"))
        .map(without_colors)
        .collect::<Vec<_>>()
        .join(" | ")
}

fn without_colors(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut escaped = false;
    for c in line.chars() {
        match (escaped, c) {
            (false, '\u{1b}') => escaped = true,
            (false, _) => out.push(c),
            (true, 'm') => escaped = false,
            (true, _) => {}
        }
    }
    out
}

#[cfg(test)]
mod tests;
