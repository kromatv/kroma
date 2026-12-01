//! The `vpn` point this module answers, and whether a network must carry
//! its peers.

use std::sync::Arc;

use kroma::host::{HostCtx, NetworkSeal};
use kroma::http::egress::Gateway;
use kroma::{blocking, Ctx, Result};

use super::{manager, rewire};
use crate::bandwidth::Range;
use crate::dtos::VpnStatusView;
use crate::points::torrents::vpn;
use crate::points::torrents::{BandwidthAsk, BandwidthView, Seal, VpnStatus};
use crate::proxycheck::VpnCheck;
use crate::DownloadManager;

const PEERS_PURPOSE: &str = "peers";

/// The gateway's SOCKS5 URL while a network is up to carry peers, as a placeholder
/// the host fills in when it starts the engine: this module never holds the token.
/// `None` means none is, and the caller asks [`must_stay_behind_a_network`] whether
/// traffic may go out directly.
pub fn proxy_url(host: &dyn HostCtx) -> Option<String> {
    (host.network_seal() == NetworkSeal::Up).then(|| gateway_placeholder(true))
}

/// The placeholder for this module's peers, kept behind a network or not.
pub fn gateway_placeholder(sealed: bool) -> String {
    format!("{{gateway:{}}}", Gateway::username(PEERS_PURPOSE, false, sealed))
}

/// Whether this server offers a network, in which case nothing may go direct.
pub fn must_stay_behind_a_network(host: &dyn HostCtx) -> bool {
    host.network_seal() != NetworkSeal::None
}

/// The download engine's kill switch and the traffic it carried, answering the
/// `vpn` point.
pub struct Vpn;

/// The `vpn` point's routes.
pub fn routes() -> kroma::Router {
    vpn::provide(Vpn)
}

fn running(ctx: &Ctx) -> Option<Arc<DownloadManager>> {
    manager(&**ctx).ok()
}

impl vpn::Provider for Vpn {
    async fn status(&self, ctx: Ctx) -> Result<Option<VpnStatus>> {
        Ok(running(&ctx).and_then(|m| m.vpn_status()).map(status_of))
    }

    async fn seal_check(&self, ctx: Ctx) -> Result<Option<Seal>> {
        let seal = blocking(move || {
            let check = running(&ctx).and_then(|m| m.vpn_check(&*ctx));
            Ok(check.map(seal_of))
        });
        Ok(seal.await.ok().flatten())
    }

    async fn restart(&self, ctx: Ctx) -> Result<Option<bool>> {
        let Some(manager) = running(&ctx) else {
            return Ok(None);
        };
        kroma::tokio::spawn(async move { manager.follow_the_network(&*ctx).await });
        Ok(Some(true))
    }

    async fn bandwidth(&self, ctx: Ctx, ask: BandwidthAsk) -> Result<Option<BandwidthView>> {
        let range: Range = rewire(&ask.range).unwrap_or_default();
        let view = blocking(move || Ok(running(&ctx).and_then(|m| m.bandwidth(&*ctx, range).ok())));
        Ok(view.await.ok().flatten().and_then(|view| rewire(&view).ok()))
    }
}

fn status_of(view: VpnStatusView) -> VpnStatus {
    VpnStatus {
        connected: view.connected,
        exit_ip: view.exit_ip,
        paused: view.paused,
    }
}

fn seal_of(check: VpnCheck) -> Seal {
    Seal {
        sealed: check.sealed(),
        proxied_ip: check.proxied_ip,
        direct_ip: check.direct_ip,
        error: check.error,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    use kroma::host::testing::StubHost;

    async fn call(path: &str) -> (kroma::axum::http::StatusCode, serde_json::Value) {
        super::super::post(routes(), StubHost::new(), path, serde_json::json!({})).await
    }

    fn running_behind_the_kill_switch() -> StubHost {
        let host = StubHost::with_core(kroma::db::testing::temp_pool("torrents-vpn"))
            .with_setting("vpnKillSwitch", serde_json::json!(true));
        crate::db::test_support::own_schema(&kroma::host::HostStorage::store(&host).get().unwrap());
        kroma::testing::with_state(&crate::DownloadsModule, host)
    }

    #[tokio::test]
    async fn every_method_answers_with_no_manager_running() {
        for path in [
            "/_port/tv.kroma.torrents/vpn/status",
            "/_port/tv.kroma.torrents/vpn/seal-check",
            "/_port/tv.kroma.torrents/vpn/restart",
            "/_port/tv.kroma.torrents/vpn/bandwidth",
        ] {
            let (status, answer) = call(path).await;

            assert_eq!(status, kroma::axum::http::StatusCode::OK, "{path}");
            assert!(answer.is_null(), "{path} answered {answer}");
        }
    }

    #[tokio::test]
    async fn a_running_manager_reports_its_traffic_and_takes_a_restart_with_no_network_to_check() {
        let host = running_behind_the_kill_switch();
        let post = |path: &'static str| {
            super::super::post(routes(), host.clone(), path, serde_json::json!({}))
        };

        let (_, traffic) = post("/_port/tv.kroma.torrents/vpn/bandwidth").await;
        let (_, restarted) = post("/_port/tv.kroma.torrents/vpn/restart").await;
        let (_, sealed) = post("/_port/tv.kroma.torrents/vpn/seal-check").await;

        assert!(traffic.is_object(), "{traffic}");
        assert_eq!(restarted, serde_json::json!(true));
        assert!(sealed.is_null());
    }

    #[test]
    fn no_bridge_means_peers_go_out_directly() {
        let host = StubHost::new();

        assert_eq!(proxy_url(&host), None);
    }

    #[test]
    fn a_network_that_is_up_carries_the_peers_and_the_token_stays_with_the_host() {
        let host = StubHost::new().with_network_seal(NetworkSeal::Up);

        assert_eq!(proxy_url(&host).as_deref(), Some("{gateway:peers.vpn}"));
    }

    #[test]
    fn a_network_that_is_down_carries_nothing_and_nothing_may_go_direct() {
        let host = StubHost::new().with_network_seal(NetworkSeal::Down);

        assert_eq!(proxy_url(&host), None);
        assert!(must_stay_behind_a_network(&host));
    }

    #[test]
    fn with_no_network_on_offer_peers_still_go_through_the_gateway() {
        assert_eq!(gateway_placeholder(false), "{gateway:peers}");
    }

    #[test]
    fn a_status_crosses_under_the_keys_the_consumer_reads() {
        let json = serde_json::to_value(status_of(VpnStatusView {
            connected: true,
            exit_ip: Some("203.0.113.7".into()),
            paused: false,
        }))
        .unwrap();

        assert_eq!(
            json,
            serde_json::json!({ "connected": true, "exitIp": "203.0.113.7", "paused": false })
        );
    }

    #[test]
    fn a_caller_that_names_no_window_is_answered_with_the_day() {
        let range: Range = rewire(&BandwidthAsk::default().range).unwrap();

        assert_eq!(range, Range::Day);
    }

    #[test]
    fn a_seal_reports_both_addresses_so_the_admin_can_compare_them() {
        let json = serde_json::to_value(seal_of(VpnCheck {
            proxied_ip: Some("198.51.100.2".into()),
            direct_ip: Some("203.0.113.7".into()),
            error: None,
        }))
        .unwrap();

        assert_eq!(json["sealed"], true);
        assert_eq!(json["proxied_ip"], "198.51.100.2");
        assert_eq!(json["direct_ip"], "203.0.113.7");
    }
}
