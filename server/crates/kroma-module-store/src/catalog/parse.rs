//! Reading a registry: following a descriptor to its index, and each record into
//! a [`CatalogModule`].

use std::sync::Arc;

use futures_util::future::join_all;
use kroma_module_manifest::{About, Contribution};
use kroma_module_supervisor::{Age, Supervisor};
use serde::Deserialize;
use serde_json::Value;

use super::{repository, Artifact, ArtifactSignature, CatalogModule, MAX_ICON_LEN};
use crate::signature::{Signature, Signing};

/// The registry contract this server speaks. A document declaring a higher one
/// is refused rather than half-read: an unknown major means fields this build
/// would silently ignore.
pub(super) const REGISTRY_API_VERSION: u64 = 1;

const NO_REGISTRY: &str = "this repository cannot be read or publishes no module: it must be public, and hold the registry.json that `kroma publish` writes";

/// The one-request module list an RFC 110 descriptor fronts, resolved against
/// the URL the descriptor was actually FETCHED from rather than the `url` it
/// declares - a registry does not get to redirect a client somewhere else by
/// describing itself as living there.
pub(super) fn index_url(descriptor: &Value, fetched_from: &str) -> anyhow::Result<Option<String>> {
    let Some(schema_version) = descriptor.get("apiVersion").and_then(Value::as_u64) else {
        return Ok(None);
    };
    // `modules` holds ids in a descriptor and records in a catalog.
    let ids_only = descriptor
        .get("modules")
        .and_then(Value::as_array)
        .is_some_and(|m| m.iter().all(Value::is_string));
    if !ids_only {
        return Ok(None);
    }
    anyhow::ensure!(
        schema_version <= REGISTRY_API_VERSION,
        "registry speaks apiVersion {schema_version}; this server speaks {REGISTRY_API_VERSION}",
    );
    Ok(Some(kroma_module_supervisor::sibling_url(
        fetched_from,
        "index.json",
    )?))
}

/// What one registry serves: its modules, and the ones its descriptor offers a
/// server's guided setup, in order.
#[derive(Default)]
pub struct Listing {
    pub modules: Vec<CatalogModule>,
    pub setup: Vec<String>,
}

/// Where registries are read from, and how old what they said may be.
#[derive(Clone, Copy)]
pub struct Registries<'a> {
    sup: &'a Supervisor,
    age: Age,
}

impl<'a> Registries<'a> {
    pub fn new(sup: &'a Supervisor, age: Age) -> Self {
        Self { sup, age }
    }

    pub(super) async fn document(&self, url: &str) -> anyhow::Result<Arc<Value>> {
        self.sup.catalog_document(url, self.age).await
    }
}

async fn descriptor(registries: Registries<'_>, url: &str) -> anyhow::Result<(Arc<Value>, String)> {
    let addresses = repository::descriptors(url);
    if addresses.is_empty() {
        return Ok((registries.document(url).await?, url.to_string()));
    }
    let read = join_all(addresses.iter().map(|address| registries.document(address))).await;
    let mut unread = None;
    for (address, document) in addresses.into_iter().zip(read) {
        match document {
            Ok(document) if document.get("apiVersion").is_some() => return Ok((document, address)),
            Ok(_) => {}
            Err(error) => unread = unread.or(Some(error)),
        }
    }
    Err(unread.map_or_else(
        || anyhow::anyhow!(NO_REGISTRY),
        |error| error.context(NO_REGISTRY),
    ))
}

/// A registry's list of modules as it wrote it, and where it was read from.
pub(super) struct Index {
    document: Arc<Value>,
    pub(super) url: String,
    setup: Vec<String>,
}

impl Index {
    pub(super) async fn read(registries: Registries<'_>, url: &str) -> anyhow::Result<Self> {
        let (raw, fetched_from) = descriptor(registries, url).await?;
        let read = match index_url(&raw, &fetched_from)? {
            Some(index) => Self {
                document: registries.document(&index).await?,
                url: index,
                setup: super::words::setup(&raw),
            },
            None => Self {
                document: raw,
                url: fetched_from,
                setup: Vec::new(),
            },
        };
        anyhow::ensure!(
            read.document.is_array(),
            "not an RFC 110 registry: expected a descriptor or a module index"
        );
        Ok(read)
    }

    pub(super) fn entries(&self) -> &[Value] {
        self.document.as_array().map_or(&[], Vec::as_slice)
    }
}

/// The modules a registry offers this server: each one's newest version, or the
/// newest older version this server runs when it refuses the newest. `signing`
/// is whose signature they must carry.
pub async fn fetch(
    registries: Registries<'_>,
    url: &str,
    signing: &Signing,
) -> anyhow::Result<Listing> {
    let index = Index::read(registries, url).await?;
    let mut modules = Vec::with_capacity(index.entries().len());
    let listed = index.entries().iter().filter_map(|entry| Some((entry, signed(entry, signing)?)));
    for (entry, newest) in listed {
        modules.push(super::versions::runnable(registries, &index.url, entry, newest).await);
    }
    Ok(Listing {
        modules,
        setup: index.setup,
    })
}

/// The row `m` describes, held to `signing`, with what its signature is worth.
pub(super) fn signed(m: &Value, signing: &Signing) -> Option<CatalogModule> {
    let mut module = parse_module(m)?;
    module.signature = Signature::of(&module);
    module.signing = signing.clone();
    Some(module)
}

pub(super) fn parse_module(m: &Value) -> Option<CatalogModule> {
    let id = m.get("id")?.as_str()?.to_string();
    Some(CatalogModule {
        schema_version: m.get("schemaVersion").and_then(Value::as_u64).unwrap_or(0),
        id,
        name: declared(m, "name").unwrap_or_default(),
        version: declared(m, "version").unwrap_or_default(),
        description: declared(m, "description").unwrap_or_default(),
        tagline: super::words::tagline(m),
        translations: super::words::translations(m),
        news: super::words::news(m),
        screenshots: crate::screenshots::read(m),
        about: About::deserialize(m).unwrap_or_default(),
        engines: engines(m),
        library: m.get("library").and_then(Value::as_bool).unwrap_or(false),
        icon: icon(m),
        dependencies: parse_deps(m, "dependencies"),
        optional_dependencies: parse_deps(m, "optionalDependencies"),
        contributes: parse_points(m, "contributes"),
        forms: super::forms::parse(m),
        consumes: parse_points(m, "consumes"),
        artifacts: each(m, "artifacts", parse_artifact),
        declaration: declaration(m),
        ui: ui(m),
        released_at: super::words::released_at(m),
        ..CatalogModule::default()
    })
}

fn ui(m: &Value) -> kroma_module_manifest::Ui {
    m.get("ui")
        .cloned()
        .map(kroma_module_manifest::read_ui)
        .unwrap_or_default()
}

fn engines(m: &Value) -> std::collections::BTreeMap<String, String> {
    m.get("engines")
        .and_then(Value::as_object)
        .map(|e| {
            e.iter()
                .filter_map(|(k, v)| Some((k.clone(), v.as_str()?.to_string())))
                .collect()
        })
        .unwrap_or_default()
}

// Only an inline data image of a sane size may reach the admin page's <img>;
// anything else from a third-party catalog is dropped.
fn icon(m: &Value) -> Option<String> {
    m.get("icon")
        .and_then(Value::as_str)
        .filter(|s| s.starts_with("data:image/") && s.len() <= MAX_ICON_LEN)
        .map(str::to_string)
}

/// What `read` makes of each entry of the list under `key`, less the entries
/// it cannot read.
pub(super) fn each<T>(m: &Value, key: &str, read: fn(&Value) -> Option<T>) -> Vec<T> {
    m.get(key)
        .and_then(Value::as_array)
        .map(|list| list.iter().filter_map(read).collect())
        .unwrap_or_default()
}

fn declaration(m: &Value) -> super::Declaration {
    super::Declaration {
        permissions: declared(m, "permissions"),
        storage: declared(m, "storage"),
        settings: declared(m, "settings"),
        helpers: declared(m, "helpers"),
        contributes: Some(
            parse_points(m, "contributes")
                .into_iter()
                .map(|(point, id)| match id {
                    Some(id) => Contribution::instance(point, id),
                    None => Contribution::new(point),
                })
                .collect(),
        ),
    }
}

fn declared<T: serde::de::DeserializeOwned>(m: &Value, key: &str) -> Option<T> {
    m.get(key)
        .and_then(|block| serde_json::from_value(block.clone()).ok())
}

// `contributes` and `consumes` are the same shape on the wire: a point, and an
// optional instance. An entry naming no point is not addressable and is dropped
// rather than guessed at.
fn parse_points(m: &Value, key: &str) -> Vec<(String, Option<String>)> {
    each(m, key, point_of)
}

fn point_of(e: &Value) -> Option<(String, Option<String>)> {
    Some((
        e.get("point")?.as_str()?.to_string(),
        e.get("id").and_then(Value::as_str).map(str::to_string),
    ))
}

// A `{ "<id>": "<range>" }` dependency map; `"*"`/blank ranges normalize away.
fn parse_deps(m: &Value, key: &str) -> Vec<(String, Option<String>)> {
    let Some(deps) = m.get(key).and_then(Value::as_object) else {
        return Vec::new();
    };
    deps.iter()
        .map(|(dep_id, range)| {
            let range = range
                .as_str()
                .map(str::trim)
                .filter(|r| !r.is_empty() && *r != "*")
                .map(str::to_string);
            (dep_id.clone(), range)
        })
        .collect()
}

/// A Subresource-Integrity string (`sha256-<base64>`, RFC 110's mandatory
/// artifact checksum) as the hex digest the installer compares against, or
/// `None` when it is not one this server can check.
pub(super) fn sha256_from_sri(integrity: &str) -> Option<String> {
    use base64::Engine as _;
    let encoded = integrity.trim().strip_prefix("sha256-")?;
    let raw = base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .ok()?;
    (raw.len() == 32).then(|| hex::encode(raw))
}

fn parse_artifact(a: &Value) -> Option<Artifact> {
    let integrity = a
        .get("integrity")
        .and_then(Value::as_str)
        .and_then(sha256_from_sri);
    Some(Artifact {
        target: a.get("target").and_then(Value::as_str).map(str::to_string),
        url: a.get("url")?.as_str()?.to_string(),
        size: a.get("size").and_then(Value::as_u64),
        sha256: integrity.or_else(|| a.get("sha256").and_then(Value::as_str).map(str::to_string)),
        signature: a
            .get("signature")
            .filter(|s| !s.is_null())
            .map(signature_of),
    })
}

fn signature_of(s: &Value) -> ArtifactSignature {
    let text = |key: &str| {
        s.get(key)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    ArtifactSignature {
        public_key: text("publicKey"),
        value: text("value"),
    }
}
