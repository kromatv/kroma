use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

use kroma::host::process::Child;
use kroma::host::{run_blocking, HostCtx};
use kroma::tokio;
use serde_json::json;
use tracing::{info, warn};

use crate::access::{Inner, RemoteAccess};
use crate::direct::{ADDRESS_SETTING, Wish};
use crate::process::{drain, spawn_tunnel};

const RECONCILE_SECS: u64 = 3;
const KILL_WAIT: Duration = Duration::from_secs(5);

impl RemoteAccess {
    // Also reaps the exit status if the child died.
    pub(crate) async fn alive(&self) -> bool {
        let mut g = self.inner.lock().await;
        let answer = g.child.as_ref().map(Child::try_wait);
        match answer {
            None => false,
            Some(Ok(None) | Err(_)) => true,
            Some(Ok(Some(status))) => {
                g.forget_child();
                g.last_error = Some(format!("cloudflared exited ({status})"));
                false
            }
        }
    }

    // The host also stops what an earlier run left when this one starts, so one
    // connector is all that ever runs.
    pub(crate) async fn kill_child(&self) {
        let child = {
            let mut g = self.inner.lock().await;
            let child = g.child.take();
            g.forget_child();
            child
        };
        let had = child.is_some();
        if let Some(child) = child {
            child.kill();
            let _ = run_blocking(move || child.wait_for(KILL_WAIT)).await;
        }
        if had {
            info!("remote access: cloudflared connector stopped");
        }
    }

    pub(crate) async fn launch(self: Arc<Self>, token: String) {
        {
            let mut g = self.inner.lock().await;
            if g.starting || g.child.is_some() {
                return;
            }
            g.starting = true;
            g.last_error = None;
        }
        let result = self.spawn_child(token.clone()).await;
        {
            let mut g = self.inner.lock().await;
            g.starting = false;
            match result {
                Ok(child) => g.started(child, token),
                Err(e) => g.failed(e),
            }
        }
        // A shutdown that landed mid-launch found no child to kill (this one
        // did not exist yet), so honour it now rather than leaving a
        // connector running with nothing left to supervise it.
        if self.stopping.load(Ordering::SeqCst) {
            self.kill_child().await;
        }
    }

    pub(crate) async fn spawn_child(self: &Arc<Self>, token: String) -> Result<Child, String> {
        let bin = self.ensure_binary().await?;
        let child = spawn_tunnel(&bin, &token)
            .map_err(|e| format!("failed to launch cloudflared ({bin}): {e}"))?;
        tokio::spawn(drain(self.clone(), child.clone()));
        Ok(child)
    }

    /// One reconcile step: make the running connector match the persisted setting.
    /// Enabled + token → launch (if down and not already starting), and restart a
    /// connector that runs with another token; otherwise → kill. Called both by
    /// the loop and immediately after a settings change so the panel reflects the
    /// action without waiting a full tick.
    ///
    /// A latched [`Self::shutdown`] outranks the setting: the module is going
    /// away, so the only correct state is "connector down".
    pub async fn reconcile(self: &Arc<Self>, host: &dyn HostCtx) {
        let stopping = self.stopping.load(Ordering::SeqCst);
        self.direct.reconcile(if stopping { Wish::Off } else { Wish::of(host) });
        self.tell_the_core(host);
        let wanted = self.wanted_token(host);
        if self.alive().await && !self.runs(wanted.as_deref()).await {
            self.kill_child().await;
        }
        let Some(token) = wanted else {
            return;
        };
        tokio::spawn(self.clone().launch(token));
    }

    fn tell_the_core(&self, host: &dyn HostCtx) {
        let reached = self.direct.reached_at();
        if host.setting_str(ADDRESS_SETTING, "") != reached {
            host.set_settings([(ADDRESS_SETTING.to_string(), json!(reached))].into());
        }
    }

    fn wanted_token(&self, host: &dyn HostCtx) -> Option<String> {
        let token = host.setting_str("remoteAccessToken", "").trim().to_string();
        let wanted = host.setting_bool("remoteAccess", false)
            && !token.is_empty()
            && !self.stopping.load(Ordering::SeqCst);
        wanted.then_some(token)
    }

    async fn runs(&self, wanted: Option<&str>) -> bool {
        let Some(wanted) = wanted else {
            return false;
        };
        let inner = self.inner.lock().await;
        inner.token.as_deref().is_none_or(|running| running == wanted)
    }

    /// Take the connector down for good: latch the reconcile loop off, then kill
    /// the child. Idempotent, and awaited by the caller that matters: the
    /// module being disabled or stopped, so the tunnel is gone before the module
    /// is.
    pub async fn shutdown(&self, host: &dyn HostCtx) {
        self.stopping.store(true, Ordering::SeqCst);
        self.kill_child().await;
        self.direct.close().await;
        self.tell_the_core(host);
        info!("remote access: connector shut down");
    }

    /// Boot hook: run the reconcile loop forever. Brings the tunnel up at boot if
    /// the admin left it enabled with a token, keeps it alive if the child dies,
    /// and takes it down promptly once disabled. No-op while disabled.
    pub fn spawn_boot(self: Arc<Self>, host: Arc<dyn HostCtx>) {
        // Re-enabling clears a previous shutdown; the running loop, if any, then
        // reconciles back up on its own tick.
        self.stopping.store(false, Ordering::SeqCst);
        self.direct.resume();
        if self.watching.swap(true, Ordering::SeqCst) {
            return;
        }
        tokio::spawn(async move {
            loop {
                self.reconcile(&*host).await;
                tokio::time::sleep(Duration::from_secs(RECONCILE_SECS)).await;
            }
        });
    }
}

impl Inner {
    fn started(&mut self, child: Child, token: String) {
        self.child = Some(child);
        self.token = Some(token);
        self.running = true;
        self.since = Some(kroma::primitives::now_iso8601());
        info!("remote access: cloudflared connector started");
    }

    fn failed(&mut self, error: String) {
        self.running = false;
        warn!("remote access: {error}");
        self.last_error = Some(error);
    }
}

#[cfg(all(test, unix))]
mod tests {
    use serde_json::json;

    use crate::direct::street::{Street, gateway_answering};
    use crate::direct::{Direct, Pace};
    use crate::test_support::{
        enabled, eventually, host, install_inert_file, install_script, remote_for, EXITING,
        REFUSED, REGISTERED, RUNNING, TOKEN,
    };

    use super::*;

    #[tokio::test]
    async fn launches_the_connector_when_enabled_with_a_token_and_stops_it_when_disabled() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);

        remote.reconcile(&host).await;
        eventually(|| async { remote.status().await.running }).await;
        let started = remote.status().await;
        host.set_settings([("remoteAccess".to_string(), json!(false))].into());
        remote.reconcile(&host).await;

        assert!(started.since.is_some());
        eventually(|| async { remote.status().await.logs.iter().any(|l| l == "hello") }).await;
        assert!(!remote.status().await.running);
        assert!(!remote.alive().await);
    }

    #[tokio::test]
    async fn records_why_the_connector_could_not_launch() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_inert_file(host.data_dir());

        remote.reconcile(&host).await;

        eventually(|| async {
            remote
                .status()
                .await
                .last_error
                .is_some_and(|e| e.contains("failed to launch cloudflared"))
        })
        .await;
        assert!(!remote.status().await.running);
    }

    #[tokio::test]
    async fn reports_a_connector_that_exited() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_script(host.data_dir(), EXITING);

        remote.reconcile(&host).await;

        eventually(|| async {
            remote
                .status()
                .await
                .last_error
                .is_some_and(|e| e.contains("cloudflared exited"))
        })
        .await;
        assert!(!remote.status().await.running);
    }

    #[tokio::test]
    async fn notices_through_reconcile_that_the_child_died() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_script(host.data_dir(), EXITING);
        remote.reconcile(&host).await;
        eventually(|| async { remote.inner.lock().await.child.is_some() }).await;

        eventually(|| async { !remote.alive().await }).await;

        let last_error = remote.inner.lock().await.last_error.clone();
        assert!(last_error.is_some_and(|e| e.contains("cloudflared exited")));
    }

    #[tokio::test]
    async fn reports_a_running_connector_that_cloudflare_refuses_as_not_connected() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_script(host.data_dir(), REFUSED);

        remote.reconcile(&host).await;

        eventually(|| async { remote.status().await.refusal.is_some() }).await;
        let status = remote.status().await;
        assert!(status.running);
        assert_eq!(status.connections, 0);
        assert_eq!(
            status.refusal.as_deref(),
            Some("Unauthorized: Invalid tunnel secret")
        );
        remote.shutdown(&host).await;
    }

    #[tokio::test]
    async fn counts_the_connections_cloudflare_registered_until_the_connector_stops() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_script(host.data_dir(), REGISTERED);

        remote.reconcile(&host).await;
        eventually(|| async { remote.status().await.connections == 1 }).await;
        remote.shutdown(&host).await;

        assert_eq!(remote.status().await.connections, 0);
    }

    #[tokio::test]
    async fn restarts_the_connector_with_a_token_saved_while_it_runs() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);
        remote.reconcile(&host).await;
        eventually(|| async { remote.status().await.running }).await;

        host.set_settings([("remoteAccessToken".to_string(), json!(" eyJuZXcifQ "))].into());
        remote.reconcile(&host).await;

        eventually(|| async { remote.inner.lock().await.token.as_deref() == Some("eyJuZXcifQ") })
            .await;
        assert!(remote.status().await.running);
        remote.shutdown(&host).await;
    }

    #[tokio::test]
    async fn a_connector_that_starts_or_runs_is_not_launched_again() {
        let host = host();
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);

        remote.inner.lock().await.starting = true;
        remote.clone().launch("while starting".into()).await;
        remote.inner.lock().await.starting = false;
        remote.clone().launch("first".into()).await;
        remote.clone().launch("while running".into()).await;
        let token = remote.inner.lock().await.token.clone();
        remote.shutdown(&host).await;

        assert_eq!(token.as_deref(), Some("first"));
    }

    #[tokio::test]
    async fn a_shutdown_that_lands_during_a_launch_stops_what_it_started() {
        let host = host();
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);
        remote.stopping.store(true, Ordering::SeqCst);

        remote.clone().launch(TOKEN.into()).await;

        let status = remote.status().await;
        assert!(status.since.is_some() && !status.running);
    }

    #[tokio::test]
    async fn stays_down_after_a_shutdown_even_when_enabled() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);

        remote.shutdown(&host).await;
        remote.reconcile(&host).await;

        let inner = remote.inner.lock().await;
        assert!(inner.child.is_none() && !inner.starting && !inner.running);
    }

    #[tokio::test]
    async fn boots_one_reconcile_loop_however_often_it_is_called() {
        let host = enabled(host());
        let remote = remote_for(&host);
        install_script(host.data_dir(), RUNNING);

        remote.clone().spawn_boot(Arc::new(host.clone()));
        remote.clone().spawn_boot(Arc::new(host.clone()));

        eventually(|| async { remote.status().await.running }).await;
        assert!(remote.watching.load(Ordering::SeqCst));
        remote.shutdown(&host).await;
    }

    #[tokio::test]
    async fn the_core_is_told_the_address_the_router_forwards_and_when_it_no_longer_does() {
        let gateway = gateway_answering("203.0.113.7");
        let host = host()
            .with_setting("remoteDirect", json!(true))
            .with_setting("httpsEnabled", json!(true));
        let remote = Arc::new(RemoteAccess {
            direct: Arc::new(Direct::new(
                host.data_dir(),
                Arc::new(Street::announcing(&gateway)),
                Pace::default(),
            )),
            ..RemoteAccess::new(host.data_dir().to_path_buf())
        });

        eventually(|| async {
            remote.reconcile(&host).await;
            host.setting_str(ADDRESS_SETTING, "") == "203.0.113.7:443"
        })
        .await;
        let written = host.settings_written().len();
        remote.reconcile(&host).await;
        let once = host.settings_written().len();
        remote.shutdown(&host).await;

        assert_eq!(once, written);
        assert_eq!(host.setting_str(ADDRESS_SETTING, "none"), "");
    }
}
