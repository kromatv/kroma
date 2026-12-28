use kroma_module_manifest::ModuleManifest;
use serde_json::{json, Value};

use super::{
    compat_verdict, declared_fields, dep_map, pick_artifact, places_fields, point_rows,
    CatalogModule,
};
use crate::refusal::Refusal;

pub(super) struct Installed<'a> {
    pub manifest: &'a ModuleManifest,
    pub update_waits: bool,
    pub held: bool,
}

/// One row of the store catalog: what the module says it is, what this server
/// makes of it, and what it declares it may do and reach.
pub(super) fn store_row(
    m: &CatalogModule,
    source: &str,
    installed: Option<Installed<'_>>,
) -> Value {
    let mut row = described(m);
    let fields = download(m)
        .into_iter()
        .chain(verdict(m, source, installed))
        .chain(declared_fields(m))
        .chain(places_fields(m));
    for (key, value) in fields {
        row[key] = value;
    }
    row
}

fn described(m: &CatalogModule) -> Value {
    json!({
        "schemaVersion": m.schema_version,
        "id": m.id,
        "name": m.name,
        "version": m.version,
        "description": m.description,
        "tagline": m.tagline,
        "translations": m.translations,
        "news": m.news,
        "author": m.about.author,
        "license": m.about.license,
        "repository": m.about.repository,
        "homepage": m.about.homepage,
        "category": m.about.category,
        "library": m.library,
        "icon": m.icon,
        "engines": m.engines,
        "dependencies": dep_map(&m.dependencies),
        "optionalDependencies": dep_map(&m.optional_dependencies),
        "consumes": point_rows(&m.consumes),
    })
}

fn download(m: &CatalogModule) -> [(String, Value); 4] {
    let artifact = pick_artifact(m);
    let sha256 = artifact.and_then(|a| a.sha256.as_ref());
    [
        ("url".into(), json!(artifact.map(|a| &a.url))),
        ("size".into(), json!(artifact.and_then(|a| a.size))),
        ("sha256".into(), json!(sha256)),
        ("signer".into(), json!(m.signature.signer())),
    ]
}

fn verdict(
    m: &CatalogModule,
    source: &str,
    installed: Option<Installed<'_>>,
) -> [(String, Value); 10] {
    let waits = installed.as_ref().is_some_and(|i| i.update_waits);
    let held = installed.as_ref().is_some_and(|i| i.held);
    let current = installed.map(|i| &i.manifest.version);
    let refusal = compat_verdict(m).err();
    let runs = refusal.is_none();
    let newer = current.is_some_and(|v| kroma_module_manifest::is_newer(&m.version, v));
    let offered = newer && !held;
    let reason = refusal.as_ref().map(Refusal::reason);
    [
        ("installedVersion".into(), json!(current)),
        ("updateAvailable".into(), json!(offered && runs)),
        ("updateBlocked".into(), json!(offered && !runs)),
        ("compatible".into(), json!(runs)),
        ("reason".into(), json!(reason)),
        ("source".into(), json!(source)),
        ("widensPermissions".into(), json!(waits)),
        ("official".into(), json!(m.official)),
        ("newest".into(), newest(m)),
        ("refusal".into(), json!(refusal)),
    ]
}

fn newest(m: &CatalogModule) -> Value {
    json!(m.newest.as_ref().map(|n| json!({
        "version": n.version,
        "refusal": n.refusal,
        "reason": n.refusal.reason(),
    })))
}
