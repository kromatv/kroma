//! The newest version of a module this server runs, read from the registry's
//! full record of it (`GET /m/{id}.json`, RFC 110), for a module whose newest
//! version this server refuses.

use std::sync::Arc;

use serde_json::{Map, Value};

use super::parse::{signed, Registries, REGISTRY_API_VERSION};
use super::{compat_verdict, CatalogModule, Newest};

const PER_VERSION: &[&str] = &[
    "schemaVersion",
    "engines",
    "library",
    "dependencies",
    "optionalDependencies",
    "definesPoints",
    "contributes",
    "consumes",
    "permissions",
    "storage",
    "settings",
    "helpers",
    "ui",
    "artifacts",
    "releasedAt",
];

/// `newest` when this server runs it. Otherwise the newest older version the
/// registry describes that it runs, carrying what `newest` needed; `newest`
/// itself when there is none, or the record cannot be read.
pub(super) async fn runnable(
    registries: Registries<'_>,
    index_url: &str,
    entry: &Value,
    newest: CatalogModule,
) -> CatalogModule {
    let Err(refusal) = compat_verdict(&newest) else {
        return newest;
    };
    let record = record_of(registries, index_url, &newest.id).await;
    match record.and_then(|record| newest_runnable(entry, &record, &newest)) {
        Some(mut older) => {
            older.newest = Some(Newest {
                version: newest.version,
                refusal,
            });
            older
        }
        None => newest,
    }
}

/// The registry's full record of `id`, `None` when it serves none that can be
/// read.
pub(super) async fn record_of(
    registries: Registries<'_>,
    index_url: &str,
    id: &str,
) -> Option<Arc<Value>> {
    let record = registries.document(&record_url(index_url, id)?).await;
    record
        .inspect_err(|e| tracing::debug!(module = %id, error = %format!("{e:#}"), "no module record to read"))
        .ok()
}

fn is_reverse_dns(id: &str) -> bool {
    let labels: Vec<&str> = id.split('.').collect();
    labels.len() > 1
        && labels.iter().all(|label| {
            !label.is_empty()
                && label
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        })
}

fn record_url(index_url: &str, id: &str) -> Option<String> {
    if !is_reverse_dns(id) {
        return None;
    }
    kroma_module_supervisor::sibling_url(index_url, &format!("m/{id}.json")).ok()
}

/// The versions `record` describes of the module `entry` lists, by version.
/// `None` when it is another module's, or in a contract this server does not
/// speak.
pub(super) fn versions_in<'a>(entry: &Value, record: &'a Value) -> Option<&'a Map<String, Value>> {
    let api = record.get("apiVersion").and_then(Value::as_u64)?;
    if api > REGISTRY_API_VERSION || record.get("id") != entry.get("id") {
        return None;
    }
    record.get("versions")?.as_object()
}

fn newest_runnable(entry: &Value, record: &Value, newest: &CatalogModule) -> Option<CatalogModule> {
    let versions = versions_in(entry, record)?;
    kroma_module_manifest::fallbacks_newest_first(
        versions.keys().map(String::as_str),
        &newest.version,
    )
    .into_iter()
    .find_map(|version| {
        let described = version_row(entry, version, versions.get(version)?)?;
        let row = signed(&described, &newest.signing)?;
        compat_verdict(&row).is_ok().then_some(row)
    })
}

/// The row `described`, one version of the module `entry` lists, would have in
/// the index: the module's own words, and nothing else of the newest version.
pub(super) fn version_row(entry: &Value, version: &str, described: &Value) -> Option<Value> {
    let mut row: Map<String, Value> = entry.as_object()?.clone();
    for key in PER_VERSION {
        row.remove(*key);
    }
    row.extend(described.as_object()?.clone());
    row.insert("version".into(), Value::String(version.into()));
    Some(Value::Object(row))
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};

    use super::{is_reverse_dns, newest_runnable, record_url};
    use crate::catalog::{test_module, CatalogModule};
    use crate::signature::Signing;

    fn newest(signing: Signing) -> CatalogModule {
        CatalogModule {
            signing,
            ..test_module("tv.kroma.vpn", "2.0.0")
        }
    }

    fn version(server: &str) -> Value {
        json!({
            "schemaVersion": 3,
            "engines": { "server": server },
            "artifacts": [{ "target": null, "url": "https://x/older.kmod", "size": 1, "sha256": "aa" }],
        })
    }

    fn entry() -> Value {
        json!({
            "id": "tv.kroma.vpn",
            "name": "VPN",
            "icon": "data:image/svg+xml,x",
            "version": "2.0.0",
            "schemaVersion": 3,
            "engines": { "server": ">=999.0.0" },
            "permissions": { "net": { "connect": ["*"] } },
            "ui": { "library.upgrades": [{ "id": "upgrades" }] },
            "artifacts": [{ "target": null, "url": "https://x/2.kmod", "size": 1, "sha256": "aa" }],
        })
    }

    fn record(versions: Value) -> Value {
        json!({ "apiVersion": 1, "id": "tv.kroma.vpn", "name": "VPN", "latest": "2.0.0", "versions": versions })
    }

    #[test]
    fn the_newest_older_version_this_server_runs_is_picked() {
        let record = record(json!({
            "2.0.0": version(">=999.0.0"),
            "1.2.0": version(">=999.0.0"),
            "1.1.0": version(">=0.0.1"),
            "1.0.0": version(">=0.0.1"),
        }));

        let picked = newest_runnable(&entry(), &record, &newest(Signing::Optional)).unwrap();

        assert_eq!(picked.version, "1.1.0");
    }

    #[test]
    fn a_newest_version_that_needs_a_newer_core_schema_falls_back_to_one_this_server_runs() {
        let newer = (crate::core_schema().version + 1).to_string();
        let needing = |core: &str| {
            let mut row = version(">=0.0.1");
            row["engines"]["core"] = json!(core);
            row["storage"] = json!({ "core": { "read": ["downloads"] } });
            row
        };
        let record = record(json!({
            "2.0.0": needing(&newer),
            "1.9.0": needing(&newer),
            "1.8.0": needing("19"),
        }));

        let picked = newest_runnable(&entry(), &record, &newest(Signing::Optional)).unwrap();

        assert_eq!(picked.version, "1.8.0");
    }

    #[test]
    fn the_picked_version_keeps_the_module_identity_and_its_own_declarations() {
        let record = record(json!({ "1.0.0": version(">=0.0.1") }));

        let picked = newest_runnable(&entry(), &record, &newest(Signing::Optional)).unwrap();

        assert_eq!(picked.name, "VPN");
        assert_eq!(picked.icon.as_deref(), Some("data:image/svg+xml,x"));
        assert_eq!(
            picked.engines.get("server").map(String::as_str),
            Some(">=0.0.1")
        );
        assert!(picked.declaration.permissions.is_none());
        assert!(picked.ui.is_empty());
        assert_eq!(picked.artifacts[0].url, "https://x/older.kmod");
    }

    #[test]
    fn a_version_described_by_its_download_alone_is_never_offered() {
        let bare = json!({ "artifacts": [{ "target": null, "url": "https://x/1.kmod", "size": 1, "sha256": "aa" }] });

        let picked = newest_runnable(
            &entry(),
            &record(json!({ "1.0.0": bare })),
            &newest(Signing::Optional),
        );

        assert!(picked.is_none());
    }

    #[test]
    fn an_unsigned_older_version_is_not_picked_where_a_signature_is_required() {
        let record = record(json!({ "1.0.0": version(">=0.0.1") }));

        let picked = newest_runnable(&entry(), &record, &newest(Signing::Required));

        assert!(picked.is_none());
    }

    #[test]
    fn a_record_for_another_module_is_not_read() {
        let mut record = record(json!({ "1.0.0": version(">=0.0.1") }));
        record["id"] = json!("tv.kroma.other");

        assert!(newest_runnable(&entry(), &record, &newest(Signing::Optional)).is_none());
    }

    #[test]
    fn a_record_in_a_registry_contract_this_server_does_not_speak_is_not_read() {
        let mut record = record(json!({ "1.0.0": version(">=0.0.1") }));
        record["apiVersion"] = json!(2);

        assert!(newest_runnable(&entry(), &record, &newest(Signing::Optional)).is_none());
    }

    #[test]
    fn a_record_is_looked_up_beside_the_index_it_came_from() {
        let url = record_url("https://modules.kroma.tv/index.json", "tv.kroma.vpn");

        assert_eq!(
            url.as_deref(),
            Some("https://modules.kroma.tv/m/tv.kroma.vpn.json")
        );
    }

    #[test]
    fn an_id_that_is_not_reverse_dns_never_becomes_a_path() {
        let ids = [
            "../secrets",
            "tv.kroma/../x",
            "nodots",
            "Tv.Kroma.Vpn",
            "tv..vpn",
        ];

        assert_eq!(ids.map(is_reverse_dns), [false; 5]);
        assert!(is_reverse_dns("tv.kroma.home-assistant2"));
        assert_eq!(
            record_url("https://modules.kroma.tv/index.json", ids[0]),
            None
        );
    }
}
