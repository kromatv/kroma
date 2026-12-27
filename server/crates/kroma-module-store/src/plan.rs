//! The install planner: resolve a root's hard `dependencies` closure against what
//! is already installed and the registry catalog, dependencies first, and derive
//! the opt-in rows the install dialog offers (declared optional deps, plus
//! contributors for the points a planned module consumes and nothing answers).
//! Pure plan math: nothing here downloads.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use anyhow::{anyhow, bail, Result};
use kroma_module_supervisor::Supervisor;
use serde_json::{json, Value};

use super::catalog::{self, CatalogModule};
use super::wanted::Wanted;
use kroma_engine::state::SharedState;

mod options;
mod rows;

pub(super) use rows::{entry_brief, plan_brief};

pub(super) struct Planned<'a> {
    pub entry: &'a CatalogModule,
    installed: Option<String>,
    requested: bool,
    widens: bool,
}

/// Post-order walk of the hard-dependency graph, so dependencies land in the
/// plan before their dependents. A dependency already present at a satisfying
/// version is skipped; one that is missing (or installed outside the declared
/// range) is planned from the catalog. A root bypasses that shortcut so an
/// explicit install/update of an already-installed module still proceeds.
pub(super) struct Planner<'a> {
    by_id: HashMap<&'a str, &'a CatalogModule>,
    present: HashMap<String, String>,
    granted: HashMap<String, kroma_module_manifest::ModuleManifest>,
    // `(point, instance)` the present modules answer, for `consumes`
    // satisfaction. Disabled modules count: the admin can enable them.
    present_answers: Vec<(String, Option<String>)>,
    pub plan: Vec<Planned<'a>>,
    planned: HashSet<String>,
    stack: Vec<String>,
}

impl<'a> Planner<'a> {
    pub(super) fn new(state: &SharedState, modules: &'a [CatalogModule]) -> Self {
        // Every module already on this server, with its version: a satisfied
        // dependency is not reinstalled.
        let manifests = kroma_module_supervisor::installed::manifests(state);
        let present_answers = manifests
            .iter()
            .flat_map(|m| {
                m.contributes
                    .iter()
                    .map(|c| (c.point.clone(), c.id.clone()))
            })
            .collect();
        let present = manifests
            .iter()
            .map(|m| (m.id.clone(), m.version.clone()))
            .collect();
        let granted = manifests.into_iter().map(|m| (m.id.clone(), m)).collect();
        let mut planner = Self::with_present(modules, present, present_answers);
        planner.granted = granted;
        planner
    }

    fn with_present(
        modules: &'a [CatalogModule],
        present: HashMap<String, String>,
        present_answers: Vec<(String, Option<String>)>,
    ) -> Self {
        Self {
            by_id: modules.iter().map(|m| (m.id.as_str(), m)).collect(),
            present,
            granted: HashMap::new(),
            present_answers,
            plan: Vec::new(),
            planned: HashSet::new(),
            stack: Vec::new(),
        }
    }

    pub(super) fn roots(&mut self, roots: &[&str]) -> Result<()> {
        for root in roots {
            self.visit(root, true)?;
        }
        Ok(())
    }

    fn visit(&mut self, id: &str, is_root: bool) -> Result<()> {
        if self.planned.contains(id) {
            return Ok(());
        }
        if self.stack.iter().any(|s| s == id) {
            bail!("dependency cycle in the registry involving '{id}'");
        }
        let entry = self.listed(id, is_root)?;
        // Fail fast with the precise blocker instead of a partial install.
        runs_here(entry)?;
        self.stack.push(id.to_string());
        for (dep_id, range) in &entry.dependencies {
            if !self.holds(dep_id, range.as_deref()) {
                self.offers_in_range(id, dep_id, range.as_deref())?;
                self.visit(dep_id, false)?;
            }
        }
        self.stack.pop();
        self.planned.insert(id.to_string());
        self.plan.push(Planned {
            entry,
            installed: self.present.get(id).cloned(),
            requested: is_root,
            widens: catalog::widens_access(entry, self.granted.get(id)),
        });
        Ok(())
    }

    fn listed(&self, id: &str, is_root: bool) -> Result<&'a CatalogModule> {
        self.by_id.get(id).copied().ok_or_else(|| {
            if is_root {
                anyhow!("'{id}' is not in the registry")
            } else {
                anyhow!("dependency '{id}' is neither installed nor in the registry")
            }
        })
    }

    fn holds(&self, dep_id: &str, range: Option<&str>) -> bool {
        self.present.get(dep_id).is_some_and(|installed| {
            range.is_none_or(|r| kroma_module_manifest::range_matches(r, installed))
        })
    }

    // The catalog's copy must itself satisfy the declared range, or the
    // auto-install would produce a combination the dependent rejects.
    fn offers_in_range(&self, id: &str, dep_id: &str, range: Option<&str>) -> Result<()> {
        let (Some(range), Some(dep)) = (range, self.by_id.get(dep_id)) else {
            return Ok(());
        };
        if kroma_module_manifest::range_matches(range, &dep.version) {
            return Ok(());
        }
        let offered = if dep.newest.is_some() {
            "the newest version this server runs is"
        } else {
            "the registry has"
        };
        bail!(
            "'{id}' needs {dep_id}@{range} but {offered} {}",
            dep.version
        )
    }
}

fn runs_here(entry: &CatalogModule) -> Result<()> {
    let id = &entry.id;
    if let Err(reason) = kroma_module_manifest::engines_satisfied(
        &entry.engines,
        entry.declaration.storage.as_ref(),
        catalog::this_server(),
    ) {
        bail!("'{id}' {reason}");
    }
    if catalog::pick_artifact(entry).is_none() {
        bail!("'{id}' is {}", super::refusal::Refusal::Native.reason());
    }
    if let Some(problem) = super::signature::problem(entry) {
        bail!("'{id}' is {problem}");
    }
    Ok(())
}

pub(super) fn root_list<'x>(root: &'x str, include: &'x [String]) -> Vec<&'x str> {
    let mut roots = vec![root];
    for id in include {
        if !roots.contains(&id.as_str()) {
            roots.push(id);
        }
    }
    roots
}

pub(super) fn first_new<'a>(plan: &[Planned<'a>]) -> Option<&'a str> {
    plan.iter()
        .find(|p| p.installed.is_none())
        .map(|p| p.entry.id.as_str())
}

/// The dry-run behind the install dialog: what installing the `wanted` module
/// (plus the opted-in extras) would actually pull, and which optional
/// dependencies could ride along. Nothing is downloaded.
pub async fn plan_view(
    state: &SharedState,
    sup: &Arc<Supervisor>,
    wanted: &Wanted,
) -> Result<Value> {
    let offered = wanted.offered(state, sup).await?;
    let mut planner = Planner::new(state, &offered.modules);
    planner.roots(&root_list(&wanted.id, &wanted.include))?;
    let total: u64 = planner
        .plan
        .iter()
        .filter_map(|p| rows::entry_size(p.entry))
        .sum();
    let (optional, missing) = planner.optional();
    let row = |p: &Planned<'_>| rows::plan_row(p, &sup.origin(&p.entry.id));
    Ok(json!({
        "requested": wanted.id,
        "held": offered.earlier,
        "modules": planner.plan.iter().map(row).collect::<Vec<_>>(),
        "optional": optional,
        "missing": missing,
        "totalSize": total,
    }))
}

#[cfg(test)]
mod tests;
