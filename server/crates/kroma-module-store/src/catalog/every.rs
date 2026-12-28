//! Every version of one module its registry still serves, for an operator who
//! wants another one than the newest.

use std::cmp::Ordering;

use anyhow::Context;
use serde_json::Value;

use super::parse::{signed, Index, Registries};
use super::versions::{record_of, version_row, versions_in};
use super::{pick_artifact, CatalogModule};
use crate::registries::Registry;
use crate::signature::Signing;

/// Every version of `id` `registry` describes, newest first, held to its signing
/// as its newest is. A native build is left out, since no server runs
/// one. A registry that keeps no record of its versions has only the newest.
pub async fn every_version(
    registries: Registries<'_>,
    registry: &Registry,
    id: &str,
) -> anyhow::Result<Vec<CatalogModule>> {
    let signing = &registry.signing();
    let index = Index::read(registries, &registry.url).await?;
    let mut entries = index.entries().iter();
    let listed = entries.find(|entry| entry.get("id").and_then(Value::as_str) == Some(id));
    let entry = listed.with_context(|| format!("'{id}' is not in the registry"))?;
    let record = record_of(registries, &index.url, id).await;
    let described = record.as_deref().and_then(|record| {
        let versions = versions_in(entry, record)?;
        Some(rows(entry, versions, signing))
    });
    Ok(described
        .filter(|versions| !versions.is_empty())
        .unwrap_or_else(|| signed(entry, signing).into_iter().collect()))
}

fn rows(
    entry: &Value,
    versions: &serde_json::Map<String, Value>,
    signing: &Signing,
) -> Vec<CatalogModule> {
    let mut rows: Vec<CatalogModule> = versions
        .iter()
        .filter_map(|(version, described)| {
            signed(&version_row(entry, version, described)?, signing)
        })
        .filter(|row| pick_artifact(row).is_some())
        .collect();
    rows.sort_by(|a, b| newest_first(&a.version, &b.version));
    rows
}

fn newest_first(a: &str, b: &str) -> Ordering {
    match (
        kroma_module_manifest::is_newer(a, b),
        kroma_module_manifest::is_newer(b, a),
    ) {
        (true, false) => Ordering::Less,
        (false, true) => Ordering::Greater,
        _ => b.cmp(a),
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn entry() -> Value {
        json!({ "schemaVersion": 3, "id": "tv.kroma.vpn", "name": "VPN", "version": "0.10.0", "releasedAt": "2026-12-20" })
    }

    fn listed(versions: Value) -> Vec<CatalogModule> {
        rows(&entry(), versions.as_object().unwrap(), &Signing::Optional)
    }

    fn component() -> Value {
        json!({ "schemaVersion": 3, "artifacts": [{ "target": null, "url": "https://x/a.kmod" }] })
    }

    #[test]
    fn versions_are_listed_newest_first_and_not_by_their_letters() {
        let versions = listed(json!({
            "0.9.0": component(), "0.10.0": component(), "0.10.0-beta.1": component(), "0.2.0": component(),
        }));

        let order: Vec<&str> = versions.iter().map(|row| row.version.as_str()).collect();
        assert_eq!(order, ["0.10.0", "0.10.0-beta.1", "0.9.0", "0.2.0"]);
        assert_eq!(versions[2].name, "VPN");
    }

    #[test]
    fn a_native_build_is_not_a_version_to_go_back_to() {
        let native = json!({ "artifacts": [{ "target": "aarch64-apple-darwin", "url": "https://x/n.kmod" }] });

        let versions = listed(json!({ "0.2.0": component(), "0.1.0": native }));

        assert_eq!(versions.len(), 1);
        assert_eq!(versions[0].version, "0.2.0");
    }

    #[test]
    fn a_version_is_dated_by_its_own_release_and_never_by_the_newest() {
        let mut dated = component();
        dated["releasedAt"] = json!("2026-11-02T08:00:00Z");

        let versions = listed(json!({ "0.2.0": dated, "0.1.0": component() }));

        assert_eq!(
            versions[0].released_at.as_deref(),
            Some("2026-11-02T08:00:00Z")
        );
        assert_eq!(versions[1].released_at, None);
    }

    #[test]
    fn versions_nobody_can_order_keep_one_order() {
        assert_eq!(newest_first("nightly", "beta"), Ordering::Less);
        assert_eq!(newest_first("beta", "nightly"), Ordering::Greater);
        assert_eq!(newest_first("1.0.0", "1.0.0"), Ordering::Equal);
    }
}
