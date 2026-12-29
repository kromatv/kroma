//! Install execution: download + checksum-verify + install a resolved plan in
//! dependency order (see [`super::plan`] for the resolution itself). All-or-nothing per module: a failed dep aborts before
//! its dependents are touched. Every operation streams `module.op.*` progress
//! frames (see [`super::events`]).

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use anyhow::{anyhow, bail, Result};
use kroma_module_manifest::Declared;
use kroma_module_supervisor::{Accept, AsksForMore, Origin, Supervisor};
use serde_json::{json, Value};

use super::artifact::{verified_artifact, Verified};
use super::catalog::{self, CatalogModule};
use super::events::Op;
use super::plan::{first_new, plan_brief, root_list, Planned, Planner};
use super::registries;
use super::wanted::Wanted;
use kroma_engine::state::SharedState;

/// Resolve, download and install the `wanted` module (plus opted-in optional
/// extras and any missing hard dependencies), dependencies first. Returns the
/// report the Store UI shows: everything actually installed, deps included.
pub async fn install_with_deps(
    state: &SharedState,
    sup: &Arc<Supervisor>,
    wanted: &Wanted,
) -> Result<Value> {
    let offered = wanted.offered(state, sup).await?;
    let mut planner = Planner::new(state, &offered.modules);
    planner.roots(&root_list(&wanted.id, &wanted.include))?;
    let op = Op::begin(state, "install", &wanted.id, plan_brief(&planner.plan));
    let chosen = Chosen {
        id: &wanted.id,
        held: offered.earlier,
        rewinds_data: wanted.rewinds_data,
    };
    match run_plan(sup, &op, &planner.plan, Asked::For(chosen)).await {
        Ok(installed) => {
            op.finish(None);
            Ok(json!({ "op": op.id(), "requested": wanted.id, "installed": installed }))
        }
        Err(e) => {
            op.finish(Some(&format!("{e:#}")));
            Err(e)
        }
    }
}

const KIB: u64 = 1024;

// The module an operator asked for, which the rest of its plan came along with.
#[derive(Clone, Copy)]
struct Chosen<'a> {
    id: &'a str,
    held: bool,
    rewinds_data: bool,
}

#[derive(Clone, Copy)]
enum Asked<'a> {
    ByNobody,
    For(Chosen<'a>),
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
struct Terms {
    unattended: bool,
    held: bool,
    rewinds_data: bool,
}

impl Asked<'_> {
    fn terms(self, id: &str) -> Terms {
        match self {
            Self::ByNobody => Terms {
                unattended: true,
                ..Terms::default()
            },
            Self::For(chosen) if chosen.id == id => Terms {
                unattended: false,
                held: chosen.held,
                rewinds_data: chosen.rewinds_data,
            },
            Self::For(_) => Terms::default(),
        }
    }
}

impl Terms {
    // What this install may declare: what the catalog row showed the operator,
    // and nothing wider than what is installed when nobody is looking.
    fn accept(self, declared: Declared<'_>) -> Accept<'_> {
        if self.unattended {
            Accept::NoWider(Some(declared))
        } else {
            Accept::Exactly(declared)
        }
    }
}

#[derive(Default)]
struct Told(AtomicU64);

impl Told {
    fn is_due(&self, received: u64, total: Option<u64>) -> bool {
        let step = total.map_or(512 * KIB, |total| (total / 100).max(64 * KIB));
        let next = self.0.load(Ordering::Relaxed) + step;
        let due = received >= next || total == Some(received);
        if due {
            self.0.store(received, Ordering::Relaxed);
        }
        due
    }
}

async fn run_plan(
    sup: &Arc<Supervisor>,
    op: &Op,
    plan: &[Planned<'_>],
    asked: Asked<'_>,
) -> Result<Vec<Value>> {
    let mut installed = Vec::new();
    for p in plan {
        let entry = p.entry;
        let told = Told::default();
        let on_progress = |received: u64, total: Option<u64>| {
            if told.is_due(received, total) {
                op.download(&entry.id, received, total);
            }
        };
        let verified = verified_artifact(sup, entry, &on_progress).await?;
        op.installing(&entry.id);
        let row = install_verified(sup, verified, asked.terms(&entry.id))
            .await
            .map_err(|e| e.context(format!("installing '{}' failed", entry.id)))?;
        op.done(&entry.id, &entry.version);
        installed.push(row);
    }
    Ok(installed)
}

async fn install_verified(
    sup: &Arc<Supervisor>,
    verified: Verified,
    terms: Terms,
) -> Result<Value> {
    let sup = sup.clone();
    tokio::task::spawn_blocking(move || {
        let manifest = sup.install(
            &verified.bytes,
            Some(&verified.id),
            kroma_module_supervisor::Source {
                signer: verified.signer.as_deref(),
                registry: Some(&verified.registry),
                held: terms.held,
                rewinds_data: terms.rewinds_data,
                ..kroma_module_supervisor::Source::registry(
                    &verified.url,
                    verified.official,
                    terms.accept(verified.declaration.as_declared()),
                )
            },
        )?;
        Ok(installed_row(&manifest, verified.signer.as_deref()))
    })
    .await
    .map_err(|_| anyhow!("install task panicked"))?
}

pub(super) async fn run_unattended(sup: &Arc<Supervisor>, op: &Op, plan: &[Planned<'_>]) -> Result<()> {
    if let Some(id) = first_new(plan) {
        tracing::info!(module = %id, "an update would install this module, so it waits for an operator to accept it from the install plan");
        return Err(AsksForMore { id: id.to_string() }.into());
    }
    if let Some(entry) = first_moved(sup, plan) {
        tracing::info!(module = %entry.id, "another catalog than the one this module came from lists the update, so it waits for an operator to accept it from the install plan");
        return Err(AsksForMore {
            id: entry.id.clone(),
        }
        .into());
    }
    if let Some(entry) = first_held(sup, plan) {
        bail!(
            "it needs '{}' {}, and that module is kept at the version it is at",
            entry.id,
            entry.version
        );
    }
    run_plan(sup, op, plan, Asked::ByNobody).await.map(|_| ())
}

fn first_moved<'a>(sup: &Supervisor, plan: &[Planned<'a>]) -> Option<&'a CatalogModule> {
    plan.iter()
        .map(|p| p.entry)
        .find(|entry| !catalog::listed_where_installed(entry, &sup.origin(&entry.id)))
}

fn first_held<'a>(sup: &Supervisor, plan: &[Planned<'a>]) -> Option<&'a CatalogModule> {
    plan.iter()
        .map(|p| p.entry)
        .find(|entry| sup.origin(&entry.id).held)
}

async fn to_reinstall(
    state: &SharedState,
    sup: &Supervisor,
    installed: registries::At<'_>,
) -> Result<CatalogModule> {
    let id = installed.id;
    let modules = registries::fetch_merged(state, sup).await?;
    let offered = modules.into_iter().find(|m| m.id == id).ok_or_else(|| {
        anyhow!("'{id}' is not in any configured registry, so it cannot be verified")
    })?;
    if offered.version == installed.version || !sup.origin(id).held {
        return Ok(offered);
    }
    registries::version_of(state, sup, installed).await
}

/// Fetch `id` from the registry again and unpack it over the installed copy.
///
/// Verified exactly like a first install: the catalog is re-read so the checksum
/// compared against is the published one, and a module no configured registry
/// carries any more is refused rather than fetched unchecked. A module kept at
/// its version is fetched at that version, and stays kept.
pub async fn reinstall(state: &SharedState, sup: &Arc<Supervisor>, id: &str) -> Result<Value> {
    let current = sup
        .installed_manifests()
        .into_iter()
        .find(|m| m.id == id)
        .map(|m| m.version)
        .ok_or_else(|| anyhow!("'{id}' is not installed or its manifest is unreadable"))?;
    let version = &current;
    let entry = &to_reinstall(state, sup, registries::At { id, version }).await?;
    let origin = sup.origin(id);
    may_reinstall(entry, &current, &origin)?;
    let verified = verified_artifact(sup, entry, &|_, _| {}).await?;
    let terms = Terms {
        held: origin.held,
        ..Asked::ByNobody.terms(id)
    };
    install_verified(sup, verified, terms)
        .await
        .map_err(|e| anyhow!("reinstalling '{id}' failed: {e:#}"))
}

fn may_reinstall(entry: &CatalogModule, current: &str, origin: &Origin) -> Result<()> {
    let id = &entry.id;
    if kroma_module_manifest::is_newer(current, &entry.version) {
        bail!(
            "'{id}' {current} is installed, and the newest version this server runs is {}; reinstalling would downgrade it",
            entry.version
        );
    }
    if !catalog::listed_where_installed(entry, origin) {
        bail!(
            "'{id}' did not come from {}, so it is not reinstalled from there; install it from the store to accept that source",
            entry.registry
        );
    }
    Ok(())
}

pub fn installed_row(
    m: &kroma_module_manifest::ModuleManifest,
    signer: Option<&str>,
) -> Value {
    json!({ "id": m.id, "name": m.name, "version": m.version, "signer": signer })
}

#[cfg(test)]
mod tests;
