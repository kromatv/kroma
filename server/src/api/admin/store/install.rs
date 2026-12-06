//! Install execution: download + checksum-verify + install a resolved plan in
//! dependency order (see [`super::plan`] for the resolution itself), plus the
//! batch update path. All-or-nothing per module: a failed dep aborts before
//! its dependents are touched. Every operation streams `module.op.*` progress
//! frames (see [`super::events`]).

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use anyhow::{anyhow, bail, Result};
use kroma_module_manifest::Declared;
use kroma_module_supervisor::{Accept, AsksForMore, Origin, Supervisor};
use serde::Serialize;
use serde_json::{json, Value};

use super::artifact::{verified_artifact, Verified};
use super::catalog::{self, CatalogModule};
use super::events::Op;
use super::plan::{entry_brief, first_new, plan_brief, root_list, Planned, Planner};
use super::registries;
use crate::state::SharedState;

/// Resolve, download and install `root_id` (plus opted-in optional extras and
/// any missing hard dependencies), dependencies first. Returns the report the
/// Store UI shows: everything actually installed, deps included.
pub async fn install_with_deps(
    state: &SharedState,
    sup: &Arc<Supervisor>,
    root_id: &str,
    include: &[String],
) -> Result<Value> {
    let modules = registries::fetch_merged(state, sup).await?;
    let mut planner = Planner::new(state, &modules);
    planner.roots(&root_list(root_id, include))?;
    let op = Op::begin(state, "install", root_id, plan_brief(&planner.plan));
    match run_plan(sup, &op, &planner.plan, Unattended::No).await {
        Ok(installed) => {
            op.finish(None);
            Ok(json!({ "op": op.id(), "requested": root_id, "installed": installed }))
        }
        Err(e) => {
            op.finish(Some(&format!("{e:#}")));
            Err(e)
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Unattended {
    Yes,
    No,
}

// What this install may declare: what the catalog row showed the operator, and
// nothing wider than what is installed when nobody is looking.
fn accepting(declared: Declared<'_>, unattended: Unattended) -> Accept<'_> {
    match unattended {
        Unattended::Yes => Accept::NoWider(Some(declared)),
        Unattended::No => Accept::Exactly(declared),
    }
}

async fn run_plan(
    sup: &Arc<Supervisor>,
    op: &Op,
    plan: &[Planned<'_>],
    unattended: Unattended,
) -> Result<Vec<Value>> {
    let mut installed = Vec::new();
    for p in plan {
        let entry = p.entry;
        let verified = {
            // Throttled: one frame per ~1% (floor 64 KiB), plus the final byte count.
            let last = AtomicU64::new(0);
            let on_progress = |received: u64, total: Option<u64>| {
                let step = total.map_or(512 * 1024, |t| (t / 100).max(64 * 1024));
                let done = total == Some(received);
                if !done && received < last.load(Ordering::Relaxed) + step {
                    return;
                }
                last.store(received, Ordering::Relaxed);
                op.download(&entry.id, received, total);
            };
            verified_artifact(sup, entry, &on_progress).await?
        };
        op.installing(&entry.id);
        let row = install_verified(sup, verified, unattended)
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
    unattended: Unattended,
) -> Result<Value> {
    let sup = sup.clone();
    tokio::task::spawn_blocking(move || {
        let manifest = sup.install(
            &verified.bytes,
            Some(&verified.id),
            kroma_module_supervisor::Source {
                signer: verified.signer.as_deref(),
                registry: Some(&verified.registry),
                ..kroma_module_supervisor::Source::registry(
                    &verified.url,
                    verified.official,
                    accepting(verified.declaration.as_declared(), unattended),
                )
            },
        )?;
        Ok(installed_row(&manifest, verified.signer.as_deref()))
    })
    .await
    .map_err(|_| anyhow!("install task panicked"))?
}

async fn run_unattended(sup: &Arc<Supervisor>, op: &Op, plan: &[Planned<'_>]) -> Result<()> {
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
    run_plan(sup, op, plan, Unattended::Yes).await.map(|_| ())
}

fn first_moved<'a>(sup: &Supervisor, plan: &[Planned<'a>]) -> Option<&'a CatalogModule> {
    plan.iter()
        .map(|p| p.entry)
        .find(|entry| !catalog::listed_where_installed(entry, &sup.origin(&entry.id)))
}

/// Fetch `id` from the registry again and unpack it over the installed copy.
///
/// Verified exactly like a first install: the catalog is re-read so the checksum
/// compared against is the published one, and a module no configured registry
/// carries any more is refused rather than fetched unchecked.
pub async fn reinstall(state: &SharedState, sup: &Arc<Supervisor>, id: &str) -> Result<Value> {
    let current = sup
        .installed_manifests()
        .into_iter()
        .find(|m| m.id == id)
        .map(|m| m.version)
        .ok_or_else(|| anyhow!("'{id}' is not installed or its manifest is unreadable"))?;
    let modules = registries::fetch_merged(state, sup).await?;
    let entry = modules.iter().find(|m| m.id == id).ok_or_else(|| {
        anyhow!("'{id}' is not in any configured registry, so it cannot be verified")
    })?;
    may_reinstall(entry, &current, &sup.origin(id))?;
    let verified = verified_artifact(sup, entry, &|_, _| {}).await?;
    install_verified(sup, verified, Unattended::Yes)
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

pub(super) fn installed_row(
    m: &kroma_module_manifest::ModuleManifest,
    signer: Option<&str>,
) -> Value {
    json!({ "id": m.id, "name": m.name, "version": m.version, "signer": signer })
}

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

/// The enabled modules a candidate version would strand: they hard-depend on
/// `id` and declare a range the candidate does not satisfy.
fn stranded_dependents(
    installed: &[kroma_module_manifest::ModuleManifest],
    enabled: &dyn Fn(&str) -> bool,
    id: &str,
    candidate: &str,
) -> Vec<String> {
    installed
        .iter()
        .filter(|m| m.id != id && enabled(&m.id))
        .filter(|m| {
            m.dependencies.iter().any(|d| {
                d.id == id
                    && d.version.as_deref().is_some_and(|range| {
                        !kroma_module_manifest::range_matches(range, candidate)
                    })
            })
        })
        .map(|m| m.id.clone())
        .collect()
}

fn takes_update(entry: &CatalogModule, current: &str) -> bool {
    kroma_module_manifest::is_newer(&entry.version, current)
        && catalog::compat_verdict(entry).is_ok()
}

/// Update every runtime-installed module (or the `only` subset) to the newest
/// compatible catalog version, off ONE catalog fetch. One `module.op.*` stream
/// covers the whole batch. `Err` only when the catalog itself is unreachable.
pub async fn update_all(
    state: &SharedState,
    sup: &Arc<Supervisor>,
    only: Option<&[String]>,
) -> Result<UpdateOutcome> {
    let modules = registries::fetch_merged(state, sup).await?;
    let by_id: std::collections::HashMap<&str, &CatalogModule> =
        modules.iter().map(|m| (m.id.as_str(), m)).collect();
    let mut outcome = UpdateOutcome::default();
    let mut targets: Vec<(&CatalogModule, String)> = Vec::new();
    let installed = sup.installed_manifests();
    for manifest in &installed {
        let (id, cur) = (manifest.id.as_str(), manifest.version.as_str());
        if only.is_some_and(|ids| !ids.iter().any(|x| x == id)) {
            continue;
        }
        let Some(entry) = by_id.get(id) else { continue };
        if !takes_update(entry, cur) {
            continue;
        }
        if catalog::widens_access(entry, Some(manifest)) {
            outcome.needs_consent.push(id.to_string());
            continue;
        }
        let stranded = stranded_dependents(
            &installed,
            &|dep_id| kroma_engine::modules::module_enabled(&state.settings, dep_id),
            id,
            &entry.version,
        );
        if !stranded.is_empty() {
            outcome.failed.push(FailedUpdate {
                id: id.to_string(),
                error: format!(
                    "{} needs a version of '{id}' this one is not: update {} first, or raise its range",
                    stranded.join(", "),
                    stranded.join(", "),
                ),
            });
            continue;
        }
        targets.push((entry, cur.to_string()));
    }
    if targets.is_empty() {
        return Ok(outcome);
    }
    let brief = Value::Array(targets.iter().map(|(e, _)| entry_brief(e)).collect());
    let op = Op::begin(state, "update", "", brief);
    for (entry, from) in targets {
        // Re-plan per module: an earlier update may have pulled a dependency
        // this one no longer needs to.
        let mut planner = Planner::new(state, &modules);
        let result = match planner.roots(&[entry.id.as_str()]) {
            Ok(()) => run_unattended(sup, &op, &planner.plan).await,
            Err(e) => Err(e),
        };
        match result {
            Ok(()) => outcome.updated.push(UpdatedModule {
                id: entry.id.clone(),
                from,
                to: entry.version.clone(),
            }),
            Err(e) if e.downcast_ref::<AsksForMore>().is_some() => {
                outcome.needs_consent.push(entry.id.clone());
            }
            Err(e) => outcome.failed.push(FailedUpdate {
                id: entry.id.clone(),
                error: format!("{e:#}"),
            }),
        }
    }
    let error =
        (!outcome.failed.is_empty()).then(|| format!("{} update(s) failed", outcome.failed.len()));
    op.finish(error.as_deref());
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
mod tests {
    use super::{
        accepting, install_verified, may_reinstall, reinstall, run_unattended, stranded_dependents,
        takes_update, Unattended,
    };
    use crate::api::admin::store::artifact::Verified;
    use crate::api::admin::store::catalog::{self, Artifact, CatalogModule, Declaration};
    use crate::api::admin::store::events::Op;
    use crate::api::admin::store::plan::Planner;
    use crate::api::test_support::{installed_module, test_app};
    use kroma_module_manifest::{Declared, Dependency, ModuleManifest};
    use kroma_module_supervisor::{Accept, AsksForMore, Origin};

    fn offered(version: &str) -> CatalogModule {
        CatalogModule {
            artifacts: vec![Artifact {
                target: None,
                url: "https://x/m.kmod".into(),
                size: Some(10),
                sha256: Some("00".into()),
                signature: None,
            }],
            ..catalog::test_module("tv.kroma.torrents", version)
        }
    }

    fn module(id: &str, deps: &[(&str, Option<&str>)]) -> ModuleManifest {
        let mut m = ModuleManifest::new(id, id, "1.0.0");
        m.dependencies = deps
            .iter()
            .map(|(dep, range)| Dependency {
                id: (*dep).to_string(),
                version: range.map(str::to_string),
            })
            .collect();
        m
    }

    #[test]
    fn a_peer_moving_past_a_dependents_range_strands_it() {
        let installed = [
            module("tv.kroma.torrents", &[]),
            module(
                "tv.kroma.acquisition",
                &[("tv.kroma.torrents", Some("^0.3.0"))],
            ),
        ];

        let stranded = stranded_dependents(&installed, &|_| true, "tv.kroma.torrents", "0.6.6");

        assert_eq!(stranded, ["tv.kroma.acquisition"]);
    }

    #[test]
    fn a_floor_the_candidate_clears_strands_nobody() {
        let installed = [
            module("tv.kroma.torrents", &[]),
            module(
                "tv.kroma.acquisition",
                &[("tv.kroma.torrents", Some(">=0.3.0"))],
            ),
        ];

        let stranded = stranded_dependents(&installed, &|_| true, "tv.kroma.torrents", "0.6.6");

        assert!(stranded.is_empty());
    }

    #[test]
    fn a_dependent_that_is_disabled_is_not_stranded() {
        let installed = [
            module("tv.kroma.torrents", &[]),
            module(
                "tv.kroma.acquisition",
                &[("tv.kroma.torrents", Some("^0.3.0"))],
            ),
        ];

        let stranded = stranded_dependents(&installed, &|_| false, "tv.kroma.torrents", "0.6.6");

        assert!(stranded.is_empty());
    }

    #[test]
    fn a_dependency_declared_with_no_range_accepts_every_version() {
        let installed = [
            module("tv.kroma.torrents", &[]),
            module("tv.kroma.acquisition", &[("tv.kroma.torrents", None)]),
        ];

        let stranded = stranded_dependents(&installed, &|_| true, "tv.kroma.torrents", "9.9.9");

        assert!(stranded.is_empty());
    }

    #[tokio::test]
    async fn verified_bytes_that_are_not_a_bundle_install_nothing() {
        let t = test_app();
        let verified = Verified {
            id: "com.example.demo".into(),
            official: false,
            registry: String::new(),
            declaration: Declaration::default(),
            url: "https://x/demo.kmod".into(),
            bytes: b"not a bundle".to_vec(),
            signer: None,
        };

        let installed = install_verified(&t.supervisor, verified, Unattended::Yes).await;

        assert!(installed.is_err());
    }

    #[tokio::test]
    async fn an_unattended_plan_that_brings_a_module_this_server_lacks_installs_nothing() {
        let t = test_app();
        let modules = [offered("0.7.0")];
        let mut planner = Planner::new(&t.state, &modules);
        planner.roots(&["tv.kroma.torrents"]).unwrap();
        let op = Op::begin(&t.state, "update", "", serde_json::Value::Null);

        let held = run_unattended(&t.supervisor, &op, &planner.plan).await;

        let held = held.unwrap_err();
        assert!(held.downcast_ref::<AsksForMore>().is_some(), "{held:#}");
        assert!(t.supervisor.installed_manifests().is_empty());
    }

    #[tokio::test]
    async fn an_unattended_plan_does_not_replace_a_module_no_catalog_installed() {
        let t = test_app();
        installed_module(&t, "tv.kroma.torrents", r#", "library": true"#);
        let modules = [offered("0.7.0")];
        let mut planner = Planner::new(&t.state, &modules);
        planner.roots(&["tv.kroma.torrents"]).unwrap();
        let op = Op::begin(&t.state, "update", "", serde_json::Value::Null);

        let held = run_unattended(&t.supervisor, &op, &planner.plan).await;

        let held = held.unwrap_err();
        assert!(held.downcast_ref::<AsksForMore>().is_some(), "{held:#}");
        assert_eq!(t.supervisor.installed_manifests()[0].version, "1.0.0");
    }

    #[tokio::test]
    async fn a_module_that_is_not_installed_is_refused_before_anything_is_fetched() {
        let t = test_app();

        let refused = reinstall(&t.state, &t.supervisor, "tv.kroma.absent").await;

        assert_eq!(
            refused.unwrap_err().to_string(),
            "'tv.kroma.absent' is not installed or its manifest is unreadable"
        );
    }

    fn origin(record: serde_json::Value) -> Origin {
        serde_json::from_value(record).unwrap()
    }

    fn official(version: &str) -> (CatalogModule, Origin) {
        let entry = CatalogModule {
            official: true,
            ..offered(version)
        };
        let record = serde_json::json!({ "kind": "registry", "installedAt": 0, "official": true });
        (entry, origin(record))
    }

    #[test]
    fn a_reinstall_that_would_downgrade_the_module_is_refused() {
        let (entry, came_from) = official("1.0.0");

        let refused = may_reinstall(&entry, "1.2.0", &came_from).unwrap_err();

        assert!(
            refused.to_string().contains("would downgrade it"),
            "{refused:#}"
        );
    }

    #[test]
    fn a_reinstall_from_another_catalog_than_the_one_it_came_from_is_refused() {
        let uploaded = origin(serde_json::json!({ "kind": "upload", "installedAt": 0 }));

        let refused = may_reinstall(&offered("1.0.0"), "1.0.0", &uploaded).unwrap_err();

        assert!(
            refused.to_string().contains("did not come from"),
            "{refused:#}"
        );
    }

    #[test]
    fn a_reinstall_of_the_same_version_from_its_own_catalog_goes_ahead() {
        let (entry, came_from) = official("1.0.0");

        assert!(may_reinstall(&entry, "1.0.0", &came_from).is_ok());
    }

    #[test]
    fn an_install_someone_is_looking_at_takes_exactly_what_its_row_showed() {
        let accepted = accepting(Declared::default(), Unattended::No);

        assert!(matches!(accepted, Accept::Exactly(_)));
    }

    #[test]
    fn an_install_nobody_is_looking_at_takes_no_more_than_is_installed_and_its_row_showed() {
        let accepted = accepting(Declared::default(), Unattended::Yes);

        assert!(matches!(accepted, Accept::NoWider(Some(_))));
    }

    #[test]
    fn a_newer_version_this_server_can_take_is_updated_to() {
        assert!(takes_update(&offered("0.7.0"), "0.6.6"));
    }

    #[test]
    fn a_newer_version_this_server_is_too_old_for_is_skipped() {
        let mut blocked = offered("0.7.0");
        blocked.engines.insert("server".into(), ">=999.0.0".into());

        assert!(!takes_update(&blocked, "0.6.6"));
    }

    #[test]
    fn a_newer_version_that_needs_a_newer_core_schema_is_skipped() {
        let mut blocked = offered("0.7.0");
        let newer = crate::core_schema().version + 1;
        blocked.engines.insert("core".into(), newer.to_string());

        assert!(!takes_update(&blocked, "0.6.44"));
    }

    #[test]
    fn a_newer_version_built_for_another_manifest_schema_is_skipped() {
        let blocked = CatalogModule {
            schema_version: 0,
            ..offered("0.7.0")
        };

        assert!(!takes_update(&blocked, "0.6.6"));
    }
}
