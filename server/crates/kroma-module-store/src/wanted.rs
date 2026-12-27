//! What an operator asked the store for: a module, at the newest version this
//! server runs or at one they chose.

use kroma_engine::state::SharedState;
use kroma_module_manifest::is_newer;
use kroma_module_supervisor::Supervisor;
use serde::Deserialize;

use super::catalog::CatalogModule;
use super::registries;
use super::versions::Here;

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Wanted {
    pub id: String,
    /// The optional modules to install alongside.
    #[serde(default)]
    pub include: Vec<String>,
    /// The version to go to, the newest this server runs when absent. An
    /// earlier one is kept: no update nobody is looking at replaces it.
    #[serde(default)]
    pub version: Option<String>,
    /// The module's database may go back to what that version reads.
    #[serde(default)]
    pub rewinds_data: bool,
}

/// The merged catalog, offering the wanted module at the version that was asked.
pub(super) struct Offered {
    pub modules: Vec<CatalogModule>,
    /// That version is an earlier one than the catalog offers.
    pub earlier: bool,
}

impl Wanted {
    pub(super) async fn offered(
        &self,
        state: &SharedState,
        sup: &Supervisor,
    ) -> anyhow::Result<Offered> {
        let mut modules = registries::fetch_merged(state, sup).await?;
        let listed = modules.iter_mut().find(|m| m.id == self.id);
        let (Some(version), Some(listed)) = (&self.version, listed) else {
            return Ok(Offered {
                modules,
                earlier: false,
            });
        };
        let earlier = is_newer(&listed.version, version);
        if listed.version != *version {
            let id = &self.id;
            *listed = registries::version_of(state, sup, registries::At { id, version }).await?;
        }
        if let Some(refusal) = Here::of(state, sup, &self.id).refuses(listed) {
            anyhow::bail!("'{}' {version} is {}", self.id, refusal.reason());
        }
        Ok(Offered { modules, earlier })
    }
}
