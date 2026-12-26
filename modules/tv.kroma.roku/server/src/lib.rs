//! The Roku module: finds the boxes on the LAN, sideloads the KROMA channel
//! onto any in developer mode, and serves that channel its screens.

#![allow(clippy::result_large_err)]

use kroma::prelude::*;

mod address;
pub mod channel;
mod config;
mod core;
mod detail;
mod discovery;
mod ecp;
mod installer;
mod lan;
mod routes;
pub mod rows;
pub mod state;
mod strings;
#[cfg(test)]
mod test_support;

pub use state::Roku;

pub struct RokuModule;

impl Module for RokuModule {
    fn routes(&self) -> Routes {
        routes::routes()
    }

    fn state(&self, ctx: &Ctx) -> impl Any + Send + Sync {
        Roku::new(module_dir(ctx.data_dir()))
    }

    async fn on_enable(&self, ctx: Ctx) {
        let _ = ctx.state::<Roku>().map(|roku| {
            kroma::tokio::spawn(async move { roku.scan().await.devices() });
        });
    }
}

/// This module's own directory under the data dir: the channel zip it hands
/// to a box and the developer password it keeps.
pub fn module_dir(data_dir: &std::path::Path) -> std::path::PathBuf {
    data_dir.join("modules").join(kroma::id!())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_module_keeps_its_files_in_its_own_install_directory() {
        assert_eq!(
            module_dir(std::path::Path::new("/data")),
            std::path::PathBuf::from("/data/modules/tv.kroma.roku")
        );
    }

    #[tokio::test]
    async fn being_turned_on_looks_for_the_boxes_without_waiting_for_them() {
        let host = kroma::testing::StubHost::new();
        let ctx = kroma::testing::ctx(kroma::testing::with_state(&RokuModule, host));

        RokuModule.on_enable(ctx.clone()).await;
        kroma::tokio::task::yield_now().await;

        assert!(ctx.state::<Roku>().unwrap().devices().is_empty());
    }

    #[test]
    fn every_console_route_requires_the_settings_permission() {
        let table = RokuModule.routes().api().unwrap();

        let requires: Vec<Option<&str>> =
            table.routes.iter().map(|r| r.requires.as_deref()).collect();

        assert_eq!(requires, [Some("settings.manage"); 6]);
    }
}
