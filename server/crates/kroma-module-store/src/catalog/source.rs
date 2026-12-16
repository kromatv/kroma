//! Which catalog an installed module takes an update from when nobody is
//! looking: the one it was installed from.

use kroma_module_manifest::ModuleManifest;
use kroma_module_supervisor::Origin;

use super::{widens_access, CatalogModule};

/// Whether `entry` comes from the catalog the module installed from `origin`
/// came from, the only one an update nobody is looking at takes it from. The
/// official catalog is the same one whatever its address.
pub fn listed_where_installed(entry: &CatalogModule, origin: &Origin) -> bool {
    origin.kind == "registry"
        && origin.official == entry.official
        && (entry.official || origin.registry.as_deref() == Some(entry.registry.as_str()))
}

/// Whether updating `installed` to `entry` waits for an operator: it asks for
/// more than was granted, or another catalog than the one it came from lists it.
pub fn update_waits(entry: &CatalogModule, installed: &ModuleManifest, origin: &Origin) -> bool {
    widens_access(entry, Some(installed)) || !listed_where_installed(entry, origin)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::super::test_module;
    use super::*;

    const THEIRS: &str = "https://theirs.example/modules.json";

    fn listed_by(registry: &str, official: bool) -> CatalogModule {
        CatalogModule {
            official,
            registry: registry.to_string(),
            ..test_module("com.example.demo", "2.0.0")
        }
    }

    fn installed_from(origin: serde_json::Value) -> Origin {
        serde_json::from_value(origin).unwrap()
    }

    #[test]
    fn an_update_from_the_catalog_a_module_came_from_is_taken() {
        let origin =
            installed_from(json!({ "kind": "registry", "installedAt": 0, "registry": THEIRS }));

        assert!(listed_where_installed(&listed_by(THEIRS, false), &origin));
    }

    #[test]
    fn an_uploaded_module_is_not_updated_from_a_catalog() {
        let origin = installed_from(json!({ "kind": "upload", "installedAt": 0 }));

        assert!(!listed_where_installed(&listed_by(THEIRS, false), &origin));
    }

    #[test]
    fn a_module_from_one_catalog_is_not_updated_from_another() {
        let origin = installed_from(
            json!({ "kind": "registry", "installedAt": 0, "registry": "https://mine.example/modules.json" }),
        );

        assert!(!listed_where_installed(&listed_by(THEIRS, false), &origin));
    }

    #[test]
    fn a_module_installed_before_its_catalog_was_recorded_is_not_updated_unattended() {
        let origin = installed_from(json!({ "kind": "registry", "installedAt": 0 }));

        assert!(!listed_where_installed(&listed_by(THEIRS, false), &origin));
    }

    #[test]
    fn an_official_module_is_updated_from_the_official_catalog_at_any_address() {
        let origin =
            installed_from(json!({ "kind": "registry", "installedAt": 0, "official": true }));

        assert!(listed_where_installed(
            &listed_by("https://mirror.example/", true),
            &origin
        ));
        assert!(!listed_where_installed(&listed_by(THEIRS, false), &origin));
    }

    #[test]
    fn a_third_party_module_is_not_updated_from_the_official_catalog_unattended() {
        let origin =
            installed_from(json!({ "kind": "registry", "installedAt": 0, "registry": THEIRS }));

        assert!(!listed_where_installed(&listed_by(THEIRS, true), &origin));
    }

    #[test]
    fn an_update_from_another_catalog_waits_though_it_asks_for_nothing_more() {
        let installed = ModuleManifest::new("com.example.demo", "Demo", "1.0.0");
        let origin = installed_from(json!({ "kind": "upload", "installedAt": 0 }));

        assert!(update_waits(&listed_by(THEIRS, false), &installed, &origin));
    }
}
