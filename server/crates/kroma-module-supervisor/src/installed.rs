//! What is installed, asked through a host's state by code that does not hold
//! the [`Supervisor`]. A host that runs no module has nothing installed.

use std::sync::Arc;

use kroma_module_host::{HostCtx, service};
use kroma_module_manifest::ModuleManifest;

use crate::{Frontend, Supervisor};

fn supervisor(state: &dyn HostCtx) -> Option<Arc<Supervisor>> {
    service::<Supervisor>(state)
}

/// The manifest of every installed module.
pub fn manifests(state: &dyn HostCtx) -> Vec<ModuleManifest> {
    supervisor(state).map_or_else(Vec::new, |s| s.installed_manifests())
}

/// A module's icon and its content type, for `GET /api/modules/<id>/icon`.
pub fn icon(state: &dyn HostCtx, id: &str) -> Option<(&'static str, Vec<u8>)> {
    supervisor(state)?.icon(id)
}

/// A module's frontend, when its bundle carries one, for the module list and
/// the `/modules/<id>@<revision>/*` route.
pub fn frontend(state: &dyn HostCtx, id: &str) -> Option<Frontend> {
    supervisor(state)?.frontend(id)
}

/// Hashes every module's frontend ahead of the first module list.
pub fn hash_frontends(state: &dyn HostCtx) {
    if let Some(supervisor) = supervisor(state) {
        supervisor.hash_frontends();
    }
}

#[cfg(test)]
mod tests;
