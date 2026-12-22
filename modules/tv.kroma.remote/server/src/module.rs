use std::path::{Path, PathBuf};

use kroma::prelude::*;
use kroma::Host;

use crate::access::RemoteAccess;

/// The Remote-access module: serves the connector's admin routes and, on
/// enable, brings the managed tunnel up (if configured) and supervises it.
pub struct RemoteModule;

impl Module for RemoteModule {
    fn routes(&self) -> Routes {
        crate::routes::routes().merge(crate::plus::routes())
    }

    fn state(&self, ctx: &Ctx) -> impl Any + Send + Sync {
        RemoteAccess::new(own_folder(ctx.data_dir()))
    }

    async fn on_enable(&self, ctx: Ctx) {
        if let Ok(remote) = ctx.state::<RemoteAccess>() {
            remote.plus.watch(ctx.clone());
            remote.spawn_boot(Host::from(ctx));
        }
    }

    async fn on_disable(&self, ctx: Ctx) {
        if let Ok(remote) = ctx.state::<RemoteAccess>() {
            remote.plus.stop(&**ctx);
            remote.shutdown(&*ctx).await;
        }
    }
}

fn own_folder(data_dir: &Path) -> PathBuf {
    data_dir.join("modules").join(kroma::id!())
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::Ordering;

    use kroma::testing::{ctx, with_state};

    use super::*;

    use crate::test_support::host;

    #[test]
    fn every_route_requires_the_settings_permission() {
        let table = RemoteModule.routes().api().unwrap();

        let requires: Vec<Option<&str>> =
            table.routes.iter().map(|r| r.requires.as_deref()).collect();

        assert_eq!(requires, [Some("settings.manage"); 9]);
    }

    #[test]
    fn keeps_its_files_in_the_only_folder_the_server_lets_it_write_in() {
        let host = with_state(&RemoteModule, host());

        let remote = ctx(host.clone()).state::<RemoteAccess>().unwrap();

        let own = ctx(host).data_dir().join("modules/tv.kroma.remote");
        assert_eq!(remote.data_dir, own);
    }

    #[test]
    fn keeps_its_files_in_the_only_folder_the_server_lets_it_write_in() {
        let host = with_state(&RemoteModule, host());

        let remote = ctx(host.clone()).state::<RemoteAccess>().unwrap();

        let own = ctx(host).data_dir().join("modules/tv.kroma.remote");
        assert_eq!(remote.data_dir, own);
    }

    #[tokio::test]
    async fn shuts_the_connector_down_when_disabled_and_watches_it_when_enabled() {
        let host = with_state(&RemoteModule, host());
        let remote = ctx(host.clone()).state::<RemoteAccess>().unwrap();

        RemoteModule.on_enable(ctx(host.clone())).await;
        let watching = remote.watching.load(Ordering::SeqCst);
        RemoteModule.on_disable(ctx(host)).await;

        assert!(watching);
        assert!(remote.stopping.load(Ordering::SeqCst));
    }
}
