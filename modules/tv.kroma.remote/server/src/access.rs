use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

use kroma::host::process::Child;
use kroma::tokio::sync::Mutex;
use serde::Serialize;
use tracing::info;

use crate::direct::{Direct, HostLan, Pace};
use crate::plus::Plus;
use crate::process::binary_version;
use crate::provision;
use crate::registration::{self, Registration};

const LOG_CAP: usize = 200;

#[derive(Default)]
pub(crate) struct Inner {
    pub(crate) child: Option<Child>,
    pub(crate) logs: VecDeque<String>,
    pub(crate) running: bool,
    pub(crate) starting: bool,
    pub(crate) since: Option<String>,
    pub(crate) last_error: Option<String>,
    pub(crate) registration: Registration,
    pub(crate) token: Option<String>,
    pub(crate) binary_version: Option<String>,
}

impl Inner {
    pub(crate) fn forget_child(&mut self) {
        self.running = false;
        self.child = None;
        self.token = None;
        self.registration = Registration::default();
    }
}

/// Supervised `cloudflared` connector, held once in [`crate::state::AppState`].
pub struct RemoteAccess {
    pub(crate) inner: Mutex<Inner>,
    pub(crate) data_dir: PathBuf,
    // Latched by `shutdown` so a reconcile - or a launch already in flight -
    // can't bring the connector back up while the module is going down.
    pub(crate) stopping: AtomicBool,
    // One reconcile loop per process, however often `spawn_boot` is called.
    pub(crate) watching: AtomicBool,
    pub(crate) direct: Arc<Direct>,
    pub(crate) plus: Arc<Plus>,
}

/// Snapshot for the admin panel. Never carries the token.
#[derive(Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct RemoteStatus {
    pub running: bool,
    pub connecting: bool,
    pub connections: usize,
    pub refusal: Option<String>,
    pub since: Option<String>,
    pub last_error: Option<String>,
    pub binary_found: bool,
    pub binary_version: Option<String>,
    pub logs: Vec<String>,
}

impl RemoteAccess {
    pub fn new(data_dir: PathBuf) -> Self {
        Self {
            inner: Mutex::new(Inner::default()),
            data_dir: data_dir.clone(),
            stopping: AtomicBool::new(false),
            watching: AtomicBool::new(false),
            direct: Arc::new(Direct::new(&data_dir, Arc::new(HostLan), Pace::default())),
            plus: Arc::new(Plus::new(&data_dir)),
        }
    }

    pub(crate) fn resolve_binary(&self) -> String {
        provision::program(&self.data_dir)
    }

    // Called from the background launch task, so a multi-MB download never blocks
    // a request.
    pub(crate) async fn ensure_binary(&self) -> Result<String, String> {
        if self.look_at_binary().await.is_some() {
            return Ok(self.resolve_binary());
        }
        self.push_log("cloudflared not found, downloading…".to_string())
            .await;
        info!("remote access: downloading cloudflared");
        provision::fetch().await?;
        self.push_log("cloudflared installed".to_string()).await;
        info!("remote access: cloudflared installed");
        Ok(self.resolve_binary())
    }

    async fn look_at_binary(&self) -> Option<String> {
        let version = binary_version(&self.resolve_binary()).await;
        self.inner.lock().await.binary_version.clone_from(&version);
        version
    }

    async fn known_version(&self) -> Option<String> {
        let known = self.inner.lock().await.binary_version.clone();
        match known {
            Some(version) => Some(version),
            None => self.look_at_binary().await,
        }
    }

    pub(crate) async fn push_log(&self, line: String) {
        let mut g = self.inner.lock().await;
        if let Some(event) = registration::read(&line) {
            g.registration.apply(event);
        }
        if g.logs.len() >= LOG_CAP {
            g.logs.pop_front();
        }
        g.logs.push_back(line);
    }

    /// Current status snapshot for the admin panel.
    pub async fn status(&self) -> RemoteStatus {
        let (running, connecting) = {
            let mut g = self.inner.lock().await;
            let exited = g.child.as_ref().and_then(|child| child.try_wait().ok().flatten());
            if let Some(status) = exited {
                g.forget_child();
                g.last_error = Some(format!("cloudflared exited ({status})"));
            }
            (g.running, g.starting)
        };
        let version = self.known_version().await;
        let g = self.inner.lock().await;
        RemoteStatus {
            running,
            connecting,
            connections: g.registration.connections(),
            refusal: g.registration.refusal(),
            since: g.since.clone(),
            last_error: g.last_error.clone(),
            binary_found: version.is_some(),
            binary_version: version,
            logs: g.logs.iter().cloned().collect(),
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use kroma::prelude::*;

    use super::*;

    use crate::test_support::{
        eventually, host, install_inert_file, install_script, remote_for, RUNNING,
    };

    const VERSION: &str = "cloudflared version 2024.1.0";

    #[test]
    fn prefers_the_cached_copy_over_the_path_lookup() {
        let host = host();
        let remote = remote_for(&host);
        let cached = install_script(host.data_dir(), RUNNING);

        let resolved = remote.resolve_binary();

        assert_eq!(resolved, cached.to_string_lossy());
    }

    #[test]
    fn falls_back_to_the_bare_binary_name_when_nothing_is_cached() {
        let host = host();
        let remote = remote_for(&host);

        let resolved = remote.resolve_binary();

        assert_eq!(resolved, provision::PROGRAM);
    }

    #[tokio::test]
    async fn keeps_an_absolute_binary_without_downloading() {
        let host = host();
        let remote = remote_for(&host);
        let cached = install_script(host.data_dir(), RUNNING);

        let bin = remote.ensure_binary().await.unwrap();

        assert_eq!(bin, cached.to_string_lossy());
    }

    #[tokio::test]
    async fn keeps_only_the_newest_log_lines() {
        let host = host();
        let remote = remote_for(&host);
        for i in 0..(LOG_CAP + 5) {
            remote.push_log(format!("line {i}")).await;
        }

        let status = remote.status().await;

        assert_eq!(status.logs.len(), LOG_CAP);
        assert_eq!(status.logs.first().map(String::as_str), Some("line 5"));
    }

    #[tokio::test]
    async fn reports_the_binary_version_and_an_idle_connector() {
        let host = host();
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);

        let status = remote.status().await;

        assert!(status.binary_found);
        assert_eq!(status.binary_version.as_deref(), Some(VERSION));
        assert!(!status.running && !status.connecting);
        assert!(status.since.is_none() && status.last_error.is_none());
    }

    #[tokio::test]
    async fn asks_the_binary_its_version_once_however_often_the_status_is_read() {
        let host = host();
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);
        let first = remote.status().await;
        install_inert_file(host.data_dir());

        let second = remote.status().await;

        assert_eq!(first.binary_version.as_deref(), Some(VERSION));
        assert_eq!(second.binary_version, first.binary_version);
    }

    #[tokio::test]
    async fn finds_a_binary_that_was_missing_a_moment_ago() {
        let host = host();
        let remote = remote_for(&host);
        install_inert_file(host.data_dir());
        let before = remote.status().await;
        install_script(host.data_dir(), RUNNING);

        let after = remote.status().await;

        assert!(!before.binary_found);
        assert_eq!(after.binary_version.as_deref(), Some(VERSION));
    }

    #[tokio::test]
    async fn looks_at_the_binary_again_before_each_launch() {
        let host = host();
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);
        let before = remote.status().await;
        install_inert_file(host.data_dir());

        remote.ensure_binary().await.unwrap();

        assert!(before.binary_found);
        assert!(!remote.status().await.binary_found);
    }

    #[tokio::test]
    async fn reports_a_missing_binary() {
        let host = host();
        let remote = remote_for(&host);
        install_inert_file(host.data_dir());

        eventually(|| async { !remote.status().await.binary_found }).await;
    }
}
