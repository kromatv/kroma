//! Bringing installed modules to the newest version their catalog offers: what
//! may move without an operator, one plan per module, and what came of it.

use std::collections::HashMap;
use std::sync::Arc;

use anyhow::Result;
use kroma_module_manifest::ModuleManifest;
use kroma_module_supervisor::{AsksForMore, Supervisor};
use serde::Serialize;
use serde_json::Value;

use super::catalog::{self, CatalogModule};
use super::events::Op;
use super::install::run_unattended;
use super::plan::{entry_brief, Planner};
use super::registries;
use kroma_engine::modules::module_enabled;
use kroma_engine::state::SharedState;

#[derive(Serialize)]
pub struct UpdatedModule {
    pub id: String,
    pub from: String,
    pub to: String,
}

#[derive(Serialize)]
pub struct FailedUpdate {
    pub id: String,
    pub error: String,
}

/// `POST /store/update`'s wire shape.
#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateOutcome {
    pub updated: Vec<UpdatedModule>,
    pub failed: Vec<FailedUpdate>,
    /// Updates that ask for more than the installed version. Nothing updates
    /// these without an operator accepting them through the install plan.
    pub needs_consent: Vec<String>,
}

impl UpdateOutcome {
    fn record(&mut self, update: Update<'_>, result: Result<()>) {
        let id = update.entry.id.clone();
        match result {
            Ok(()) => self.updated.push(UpdatedModule {
                id,
                from: update.from.to_string(),
                to: update.entry.version.clone(),
            }),
            Err(e) if e.downcast_ref::<AsksForMore>().is_some() => self.needs_consent.push(id),
            Err(e) => self.failed.push(FailedUpdate {
                id,
                error: format!("{e:#}"),
            }),
        }
    }

    fn failure(&self) -> Option<String> {
        (!self.failed.is_empty()).then(|| format!("{} update(s) failed", self.failed.len()))
    }
}

struct Update<'a> {
    entry: &'a CatalogModule,
    from: &'a str,
}

fn refuses(manifest: &ModuleManifest, candidate: &CatalogModule) -> bool {
    manifest.dependencies.iter().any(|d| {
        d.id == candidate.id
            && d.version.as_deref().is_some_and(|range| {
                !kroma_module_manifest::range_matches(range, &candidate.version)
            })
    })
}

/// The modules `enabled` that hard-depend on `candidate` in a range its version
/// is not in.
pub(super) fn stranded_by<'a>(
    installed: &'a [ModuleManifest],
    enabled: &dyn Fn(&str) -> bool,
    candidate: &CatalogModule,
) -> Vec<&'a ModuleManifest> {
    installed
        .iter()
        .filter(|m| m.id != candidate.id && enabled(&m.id))
        .filter(|m| refuses(m, candidate))
        .collect()
}

fn starts_programs(manifest: &ModuleManifest) -> bool {
    manifest
        .permissions
        .as_ref()
        .is_some_and(|permissions| !permissions.run.is_empty())
}

fn takes_update(entry: &CatalogModule, current: &str) -> bool {
    kroma_module_manifest::is_newer(&entry.version, current)
        && catalog::compat_verdict(entry).is_ok()
}

/// What is installed against what the catalogs offer.
struct Review<'a> {
    installed: &'a [ModuleManifest],
    offered: HashMap<&'a str, &'a CatalogModule>,
    enabled: &'a dyn Fn(&str) -> bool,
    held: &'a dyn Fn(&str) -> bool,
}

impl<'a> Review<'a> {
    fn new(
        installed: &'a [ModuleManifest],
        modules: &'a [CatalogModule],
        enabled: &'a dyn Fn(&str) -> bool,
    ) -> Self {
        Self {
            installed,
            offered: modules.iter().map(|m| (m.id.as_str(), m)).collect(),
            enabled,
            held: &|_| false,
        }
    }

    /// The updates to run, of every module or of the `only` ones, those of
    /// modules that start programs first. What cannot move on its own goes
    /// straight to `outcome`.
    fn updates(&self, only: Option<&[String]>, outcome: &mut UpdateOutcome) -> Vec<Update<'a>> {
        let mut updates = Vec::new();
        for manifest in self.asked(only) {
            let Some(entry) = self.newer(manifest) else {
                continue;
            };
            if catalog::widens_access(entry, Some(manifest)) {
                outcome.needs_consent.push(manifest.id.clone());
            } else if let Some(failed) = self.stranding(entry) {
                outcome.failed.push(failed);
            } else {
                updates.push(Update {
                    entry,
                    from: &manifest.version,
                });
            }
        }
        updates
    }

    fn asked(&self, only: Option<&[String]>) -> Vec<&'a ModuleManifest> {
        let mut asked: Vec<&ModuleManifest> = self
            .installed
            .iter()
            .filter(|m| only.is_none_or(|ids| ids.contains(&m.id)) && !(self.held)(&m.id))
            .collect();
        asked.sort_by_key(|manifest| !starts_programs(manifest));
        asked
    }

    fn newer(&self, manifest: &ModuleManifest) -> Option<&'a CatalogModule> {
        let entry = *self.offered.get(manifest.id.as_str())?;
        takes_update(entry, &manifest.version).then_some(entry)
    }

    fn stranding(&self, entry: &CatalogModule) -> Option<FailedUpdate> {
        let id = &entry.id;
        let stranded = stranded_by(self.installed, self.enabled, entry);
        let names: Vec<&str> = stranded.iter().map(|m| m.id.as_str()).collect();
        let names = names.join(", ");
        (!stranded.is_empty()).then(|| FailedUpdate {
            id: id.clone(),
            error: format!(
                "{names} needs a version of '{id}' this one is not: update {names} first, or raise its range"
            ),
        })
    }
}

fn brief(updates: &[Update<'_>]) -> Value {
    Value::Array(updates.iter().map(|u| entry_brief(u.entry)).collect())
}

/// Update every runtime-installed module (or the `only` subset) to the newest
/// compatible catalog version, off ONE catalog fetch, less the ones kept at the
/// version they are at. One `module.op.*` stream covers the whole batch. `Err`
/// only when the catalog itself is unreachable.
pub async fn update_all(
    state: &SharedState,
    sup: &Arc<Supervisor>,
    only: Option<&[String]>,
) -> Result<UpdateOutcome> {
    let modules = registries::fetch_merged(state, sup).await?;
    let installed = sup.installed_manifests();
    let enabled = |id: &str| module_enabled(&state.settings, id);
    let held = |id: &str| sup.origin(id).held;
    let mut outcome = UpdateOutcome::default();
    let updates = Review {
        held: &held,
        ..Review::new(&installed, &modules, &enabled)
    }
    .updates(only, &mut outcome);
    if updates.is_empty() {
        return Ok(outcome);
    }
    let op = Op::begin(state, "update", "", brief(&updates));
    for update in updates {
        // Re-plan per module: an earlier update may have pulled a dependency
        // this one no longer needs to.
        let mut planner = Planner::new(state, &modules);
        let result = match planner.roots(&[update.entry.id.as_str()]) {
            Ok(()) => run_unattended(sup, &op, &planner.plan).await,
            Err(e) => Err(e),
        };
        outcome.record(update, result);
    }
    op.finish(outcome.failure().as_deref());
    Ok(outcome)
}

/// Boot-time auto-update (opt-out via the `moduleAutoUpdate` setting), so a
/// server update alone keeps the modules current instead of leaving the admin
/// to update each one by hand. Best-effort: failures are logged and skipped.
pub async fn auto_update(state: &SharedState, sup: &Arc<Supervisor>) -> Vec<UpdatedModule> {
    match update_all(state, sup, None).await {
        Ok(outcome) => {
            for f in &outcome.failed {
                tracing::warn!(module = %f.id, error = %f.error, "module auto-update failed");
            }
            for u in &outcome.updated {
                tracing::info!(module = %u.id, from = %u.from, to = %u.to, "auto-updated module");
            }
            outcome.updated
        }
        Err(e) => {
            tracing::warn!(error = %format!("{e:#}"), "module auto-update: catalog fetch failed");
            Vec::new()
        }
    }
}

#[cfg(test)]
mod tests;
