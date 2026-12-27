//! Torrent download engines behind one [`DownloadClient`] trait, so the
//! server's DownloadManager is engine-agnostic: the rqbit helper this module
//! starts, a Transmission daemon and a qBittorrent WebUI all look the same.

#![allow(clippy::result_large_err)]

#[cfg(target_family = "wasm")]
extern crate kroma_sqlite_guest as rusqlite;

use kroma::prelude::*;
use kroma::Host;

mod announce;
pub mod bandwidth;
pub(crate) mod bencode;
pub mod db;
pub mod downloads;
pub mod dtos;
mod folder_mapping;
pub(crate) mod magnet;
pub mod organize;
pub mod points;
pub mod port;
pub mod proxycheck;
pub mod routes;
mod rqbit;
mod rqbit_session;
#[cfg(test)]
pub(crate) mod test_support;
pub mod torrent_file;
mod viewing;
pub(crate) mod zero_as_none;

pub use dtos::*;
pub use folder_mapping::FolderMapping;
pub use rqbit::{LookingAgain, RqbitConfig, RqbitEngine, StillAdding};
pub use downloads::{active_proxy_url, DownloadDb, DownloadManager, GrabSpec, LABEL};

/// The Downloads module: the queue, the download-client and organize admin
/// routes, the points it defines and answers, and the rqbit helper's
/// lifecycle, so disabling it stops the running engine.
pub struct DownloadsModule;

impl Module for DownloadsModule {
    fn routes(&self) -> Routes {
        routes::routes()
    }

    fn reads(&self) -> &'static [&'static str] {
        routes::READS
    }

    fn events(&self) -> Events {
        viewing::events()
    }

    fn points(&self) -> Router {
        port::ledger::routes()
            .merge(port::vpn::routes())
            .merge(points::torrents::client::provide(port::client::Embedded))
    }

    fn state(&self, ctx: &Ctx) -> impl Any + Send + Sync {
        DownloadManager::new(
            Host::from(ctx.clone()),
            ctx.data_dir(),
            (**ctx).db().clone(),
            (**ctx).store().clone(),
        )
    }

    fn migrations(&self) -> &'static str {
        db::MIGRATIONS
    }

    fn steps(&self) -> &'static [kroma::db::Step] {
        db::STEPS
    }

    async fn on_enable(&self, ctx: Ctx) {
        let Ok(downloads) = ctx.state::<DownloadManager>() else {
            return;
        };
        downloads.seed_embedded_client();
        downloads.ensure_monitor(Host::from(ctx.clone()));
        kroma::tokio::spawn(async move {
            downloads.ensure_rqbit(&*ctx).await;
            downloads.resume_after_enable();
        });
    }

    async fn on_disable(&self, ctx: Ctx) {
        if let Ok(downloads) = ctx.state::<DownloadManager>() {
            downloads.disable_embedded();
        }
    }
}

pub mod engine;
pub use dtos::VpnStatusView;
pub use engine::{
    magnet_info_hash, AddTorrentReq, ClientDef, DownloadClient, TorrentFileEntry, TorrentState,
    TorrentStatus,
};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_magnet_info_hash() {
        let m = "magnet:?xt=urn:btih:ABCDEF0123456789ABCDEF0123456789ABCDEF01&dn=Thing&tr=udp://x";
        assert_eq!(
            magnet_info_hash(m).as_deref(),
            Some("abcdef0123456789abcdef0123456789abcdef01")
        );
        assert_eq!(magnet_info_hash("magnet:?xt=urn:btih:short"), None);
        assert_eq!(magnet_info_hash("https://example.com/file.torrent"), None);
    }

    #[test]
    fn this_module_answers_only_for_the_embedded_engine() {
        assert_eq!(engine::EMBEDDED_KIND, "rqbit");
        assert_eq!(engine::remote::DOWNLOAD_CLIENT, "tv.kroma.torrents/client");
    }

    #[test]
    fn the_module_hears_every_turn_of_a_viewing_its_end_included_and_someone_browsing() {
        let mut topics = downloads::VIEWING_TOPICS.to_vec();
        topics.push(downloads::BROWSING_TOPIC);

        assert_eq!(DownloadsModule.events().topics(), topics);
    }

    #[test]
    fn the_module_migrates_its_own_database() {
        assert_eq!(DownloadsModule.migrations(), db::MIGRATIONS);
        assert!(!db::MIGRATIONS.trim().is_empty());
        assert_eq!(DownloadsModule.steps().len(), db::STEPS.len());
    }

    #[test]
    fn the_client_and_organize_routes_require_their_permission_and_the_rest_check_by_hand() {
        let table = DownloadsModule.routes().api().unwrap();

        let required = |permission: &str| {
            let routes = table.routes.iter();
            routes
                .filter(|route| route.requires.as_deref() == Some(permission))
                .map(|route| route.name.as_str())
                .collect::<Vec<_>>()
        };

        assert_eq!(
            required("settings.manage"),
            ["clients", "create_client", "update_client", "delete_client", "test_client", "save_limits"]
        );
        assert_eq!(
            required("library.manage"),
            ["naming", "save_naming", "sample", "preview", "apply"]
        );
        assert_eq!(table.routes.len(), 21);
    }

    #[tokio::test]
    async fn enabling_without_a_download_manager_is_a_no_op_rather_than_a_panic() {
        let ctx = kroma::testing::ctx(kroma::testing::StubHost::new());

        DownloadsModule.on_enable(ctx.clone()).await;
        DownloadsModule.on_disable(ctx).await;
    }

    fn status_of_d1(host: &kroma::testing::StubHost) -> String {
        let ledger = host.db().get().unwrap();
        db::get_download(&ledger, "d1").unwrap().unwrap().status
    }

    #[tokio::test]
    async fn disabling_the_module_pauses_the_embedded_engine_s_downloads_until_it_is_enabled_again() {
        let host =
            kroma::testing::StubHost::with_core(kroma::db::testing::temp_pool("torrents-disable"));
        db::insert_download(
            host.db(),
            &db::test_support::download("d1", "downloading", 1),
        )
        .unwrap();
        db::test_support::own_schema(&host.store().get().unwrap());
        let host = kroma::testing::with_state(&DownloadsModule, host);
        let ctx = kroma::testing::ctx(host.clone());

        DownloadsModule.on_disable(ctx.clone()).await;
        let disabled = status_of_d1(&host);
        DownloadsModule.on_enable(ctx).await;

        assert_eq!(disabled, "paused");
        while status_of_d1(&host) == "paused" {
            kroma::tokio::time::sleep(std::time::Duration::from_millis(10)).await;
        }
        let store = host.store().get().unwrap();
        assert!(db::get_download_client(&store, db::EMBEDDED_CLIENT_ID).unwrap().is_some());
    }
}
