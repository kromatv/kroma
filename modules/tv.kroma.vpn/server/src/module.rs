use kroma::points::network;
use kroma::prelude::*;

use crate::network::Networks;
use crate::routes;
use crate::vpn::Vpn;

/// The VPN module: serves the bridge's admin routes and the `network` point,
/// and, on enable, brings the WireGuard-to-SOCKS5 bridge up (from the stored
/// config); on disable, tears it down so nothing is left tunnelling.
pub struct VpnModule;

impl Module for VpnModule {
    fn routes(&self) -> Routes {
        routes::routes()
    }

    fn points(&self) -> Router {
        network::provide(Networks)
    }

    fn state(&self, ctx: &Ctx) -> impl Any + Send + Sync {
        Vpn::new(ctx.data_dir().to_path_buf())
    }

    async fn on_enable(&self, ctx: Ctx) {
        if let Ok(vpn) = ctx.state::<Vpn>() {
            vpn.resume();
            vpn.apply(&**ctx).await;
        }
    }

    async fn on_disable(&self, ctx: Ctx) {
        if let Ok(vpn) = ctx.state::<Vpn>() {
            vpn.stop().await;
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use kroma::testing::{ctx, with_state, StubHost};

    use super::*;
    use crate::test_support::{configured_host, eventually, install_script, RUNNING};

    #[test]
    fn every_console_route_the_generated_client_reaches_requires_the_settings_permission() {
        let table = VpnModule.routes().api().unwrap();

        let requires: Vec<Option<&str>> =
            table.routes.iter().map(|r| r.requires.as_deref()).collect();

        assert_eq!(requires, [Some("settings.manage"); 3]);
    }

    #[tokio::test]
    async fn enable_starts_the_bridge_and_disable_takes_it_down() {
        let base = configured_host();
        install_script(base.data_dir(), RUNNING);
        let host = with_state(&VpnModule, base);
        let vpn = ctx(host.clone()).state::<Vpn>().unwrap();

        VpnModule.on_enable(ctx(host.clone())).await;

        eventually(|| async { vpn.running().await }).await;
        VpnModule.on_disable(ctx(host)).await;
        assert!(!vpn.running().await);
    }

    #[tokio::test]
    async fn enable_and_disable_without_its_state_do_nothing() {
        let host = StubHost::new();

        VpnModule.on_enable(ctx(host.clone())).await;
        VpnModule.on_disable(ctx(host)).await;
    }
}
