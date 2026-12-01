//! mDNS / DNS-SD advertising so LAN clients can find the server without manual
//! configuration: a `_kroma._tcp` service plus the `kroma.local` hostname.
//! Best-effort — if mDNS can't start the server runs fine without it.

use std::sync::{Mutex, PoisonError};

use kroma::host::lan::{self, LanService};
use kroma::prelude::*;
use kroma::tracing::{info, warn};

pub const HOSTNAME: &str = "kroma.local.";
pub const SERVICE_TYPE: &str = "_kroma._tcp.local.";

/// What this module publishes for a server listening on `port`.
pub fn service(port: u16, instance: &str) -> LanService {
    LanService {
        kind: SERVICE_TYPE.to_string(),
        name: instance.to_string(),
        host: HOSTNAME.to_string(),
        port,
        properties: vec![
            ("path".to_string(), "/api".to_string()),
            ("version".to_string(), kroma::version!().to_string()),
        ],
    }
}

/// Publish the server until [`lan::withdraw`] or until this module stops.
pub fn advertise(port: u16, instance: &str) -> kroma::anyhow::Result<u64> {
    info!("mDNS: advertising {HOSTNAME} on :{port} ({SERVICE_TYPE})");
    lan::announce(service(port, instance)).map_err(kroma::anyhow::Error::msg)
}

/// Lifecycle only, no routes: advertises the server between enable and
/// disable, when the `localDiscovery` setting allows it.
pub struct MdnsModule;

#[derive(Default)]
struct Announcement(Mutex<Option<u64>>);

impl Announcement {
    fn hold(&self, announcement: u64) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(announcement);
    }

    fn take(&self) -> Option<u64> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner).take()
    }
}

// The core's port, not this helper process's: the advertised `.local` address
// has to point at the server.
fn core_port() -> Option<u16> {
    std::env::var("KROMA_CORE_PORT").ok()?.parse().ok()
}

impl Module for MdnsModule {
    fn state(&self, _ctx: &Ctx) -> impl Any + Send + Sync {
        Announcement::default()
    }

    async fn on_enable(&self, ctx: Ctx) {
        if !ctx.setting_bool("localDiscovery", true) {
            info!("mDNS: local discovery disabled in settings");
            return;
        }
        let Some(port) = core_port() else {
            warn!("mDNS: no KROMA_CORE_PORT; not advertising");
            return;
        };
        let Ok(held) = ctx.state::<Announcement>() else {
            return;
        };
        match advertise(port, "KROMA") {
            Ok(announcement) => held.hold(announcement),
            Err(e) => warn!(error = %format!("{e:#}"), "mDNS advertising unavailable"),
        }
    }

    async fn on_disable(&self, ctx: Ctx) {
        let held = ctx.state::<Announcement>().ok();
        if let Some(announcement) = held.and_then(|held| held.take()) {
            lan::withdraw(announcement);
        }
    }
}

#[cfg(test)]
mod tests {
    use kroma::serde_json::json;
    use kroma::testing::{ctx, with_state, StubHost};

    use super::*;

    static CORE_PORT: Mutex<()> = Mutex::new(());

    fn with_core_port<T>(f: impl FnOnce() -> T) -> T {
        let _held = CORE_PORT
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        f()
    }

    fn block_on<F: std::future::Future>(f: F) -> F::Output {
        kroma::tokio::runtime::Builder::new_current_thread()
            .build()
            .unwrap()
            .block_on(f)
    }

    fn enabled_ctx(host: StubHost) -> Ctx {
        ctx(with_state(&MdnsModule, host))
    }

    fn announced(ctx: &Ctx) -> Option<u64> {
        ctx.state::<Announcement>().unwrap().take()
    }

    #[test]
    fn the_advertised_names_have_the_shapes_dns_sd_requires() {
        // DNS-SD names are fully-qualified: without the trailing dot a resolver
        // treats them as relative and appends the search domain, so
        // `kroma.local` becomes `kroma.local.lan` and nothing resolves.
        assert!(HOSTNAME.ends_with('.'), "{HOSTNAME}");
        assert!(SERVICE_TYPE.ends_with('.'), "{SERVICE_TYPE}");
        // The client that looks us up hardcodes the same string.
        assert_eq!(SERVICE_TYPE, "_kroma._tcp.local.");
        assert!(
            HOSTNAME.ends_with(".local."),
            "a .local name is what clients try"
        );
    }

    #[test]
    fn the_published_service_names_the_server_and_its_api_path() {
        let published = service(4040, "KROMA");

        assert_eq!(published.kind, SERVICE_TYPE);
        assert_eq!(published.host, HOSTNAME);
        assert_eq!(published.port, 4040);
        assert!(published
            .properties
            .contains(&("path".to_string(), "/api".to_string())));
    }

    #[test]
    fn the_advertised_port_is_the_cores_not_this_modules_own() {
        with_core_port(|| {
            std::env::set_var("KROMA_CORE_PORT", "4040");
            assert_eq!(core_port(), Some(4040));
            std::env::set_var("KROMA_CORE_PORT", "http://kroma.local");
            assert_eq!(core_port(), None, "never a guessed port");
            std::env::remove_var("KROMA_CORE_PORT");
            assert_eq!(core_port(), None);
        });
    }

    #[test]
    fn the_published_service_names_the_module_s_version_not_the_crate_s() {
        let published = service(4040, "KROMA");

        let version = published
            .properties
            .iter()
            .find(|(key, _)| key == "version");

        assert_eq!(version.map(|(_, v)| v.as_str()), Some(kroma::version!()));
        assert_ne!(kroma::version!(), env!("CARGO_PKG_VERSION"));
    }

    #[test]
    fn the_module_owns_no_tables_and_serves_no_routes() {
        assert!(MdnsModule.migrations().is_empty());
        assert!(MdnsModule.routes().api().is_none());
    }

    #[kroma::test]
    async fn discovery_switched_off_in_settings_leaves_nothing_announced() {
        let ctx = enabled_ctx(StubHost::new().with_setting("localDiscovery", json!(false)));

        MdnsModule.on_enable(ctx.clone()).await;

        assert_eq!(announced(&ctx), None);
    }

    #[test]
    fn a_server_that_names_no_port_gets_nothing_advertised_rather_than_a_guessed_one() {
        let ctx = enabled_ctx(StubHost::new());

        with_core_port(|| {
            std::env::remove_var("KROMA_CORE_PORT");
            block_on(MdnsModule.on_enable(ctx.clone()));
        });

        assert_eq!(announced(&ctx), None);
    }

    #[test]
    fn a_network_that_refuses_the_announcement_leaves_nothing_held() {
        let ctx = enabled_ctx(StubHost::new());

        with_core_port(|| {
            std::env::set_var("KROMA_CORE_PORT", "4040");
            block_on(MdnsModule.on_enable(ctx.clone()));
            std::env::remove_var("KROMA_CORE_PORT");
        });

        assert_eq!(announced(&ctx), None);
    }

    #[kroma::test]
    async fn disabling_a_module_that_never_started_advertising_is_a_no_op_the_kernel_can_repeat() {
        let ctx = enabled_ctx(StubHost::new());

        MdnsModule.on_disable(ctx.clone()).await;
        MdnsModule.on_disable(ctx.clone()).await;

        assert_eq!(announced(&ctx), None);
    }

    #[kroma::test]
    async fn disabling_withdraws_what_enabling_held() {
        let ctx = enabled_ctx(StubHost::new());
        ctx.state::<Announcement>().unwrap().hold(7);

        MdnsModule.on_disable(ctx.clone()).await;

        assert_eq!(announced(&ctx), None);
    }
}
