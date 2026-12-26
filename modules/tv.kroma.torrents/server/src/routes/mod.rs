//! The Downloads module's admin API, served under its `/api/admin/m/<id>` mount.

mod actions;
mod add;
mod bandwidth;
mod clients;
mod contents;
mod limits;
mod link;
mod organize;
mod queue;
mod view;

use std::sync::Arc;

use kroma::domain::User;
use kroma::host::{service, HostStorage};
use kroma::prelude::*;
use kroma::Host;

use crate::DownloadManager;

/// The routes that answer from the databases and the host alone, so they wait for
/// neither the engine nor the monitor.
pub const READS: &[&str] = &[
    "/download-clients",
    "/downloads",
    "/downloads/bandwidth",
    "/downloads/candidates",
    "/downloads/episodes",
    "/downloads/limits",
    "/organize/naming",
    "/organize/preview",
];

/// Mounted behind the module's enabled-gate by the host, so the whole surface
/// 404s while the module is disabled. The routes reading a query string, the
/// `.torrent` upload and the `POST` aliases stay plain axum routes.
pub fn routes() -> Routes {
    routes![
        actions::pause,
        actions::resume,
        actions::reannounce,
        actions::retry,
        actions::pause_all,
        actions::resume_all,
        actions::reannounce_all,
        clients::clients,
        clients::create_client,
        clients::update_client,
        clients::delete_client,
        clients::test_client,
        contents::contents,
        limits::limits,
        limits::save_limits,
        link::link,
        organize::naming,
        organize::save_naming,
        organize::sample,
        organize::preview,
        organize::apply,
    ]
    .merge(plain())
}

fn plain() -> Router {
    actions::plain()
        .merge(queue::routes::<Host>())
        .merge(bandwidth::routes::<Host>())
        .merge(add::routes::<Host>())
        .merge(link::plain())
        .merge(contents::plain())
}

pub(super) fn dm<S: HostStorage>(state: &S) -> Arc<DownloadManager> {
    service::<DownloadManager>(state).expect("download manager registered")
}

pub(super) fn require_downloads(user: &User) -> Result {
    if user.can(Permission::RequestsManage) || user.can(Permission::SettingsManage) {
        return Ok(());
    }
    Err(Error::forbidden())
}

#[cfg(test)]
mod tests;
