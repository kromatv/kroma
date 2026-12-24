//! The module Store: browse a registry catalog, plan and install (with
//! automatic dependency resolution + checksum verification), update and
//! uninstall runtime `.kmod` modules. Long operations stream `module.op.*`
//! progress frames over the event bus (see [`events`]).
//!
//! A "registry" is any static host serving a catalog index (see [`catalog`])
//! plus the `.kmod` files it points at. The Store reads a list of them (see
//! [`registries`]): one pinned official catalog, whose URL the
//! `moduleRegistryUrl` setting overrides, plus any the operator added.

mod artifact;
pub mod catalog;
pub mod events;
pub mod install;
pub mod offers;
pub mod plan;
mod refusal;
pub mod registries;
mod signature;
#[cfg(test)]
mod test_support;
pub mod uninstall;
pub mod update;

// Default module registry: the first-party catalog worker (see
// apps/modules). It reads `modules.json` off the latest GitHub
// Release, edge-caches it with a stale fallback, and serves a browsable page
// at the bare origin. Overridable via the `moduleRegistryUrl` setting.
const DEFAULT_REGISTRY: &str = "https://modules.kroma.tv/registry.json";

/// The core schema this server carries, which a module's `engines.core` is
/// checked against.
pub fn core_schema() -> &'static kroma_module_manifest::CoreSchema {
    static CORE: std::sync::LazyLock<kroma_module_manifest::CoreSchema> =
        std::sync::LazyLock::new(|| {
            serde_json::from_str(kroma_db::CORE_TABLE_VERSIONS)
                .expect("the table_versions.json kroma-db's own tests derive")
        });
    &CORE
}
