//! Whether a version asks for more than the installed one was granted.

use std::collections::BTreeMap;

use crate::{Contribution, CoreScope, Helper, ModuleManifest, Permissions, SettingsScope, Storage};

/// What a version declares it may do and reach, read off a catalog row or a
/// bundle's manifest. A part left `None` is one the declaration does not state.
#[derive(Debug, Clone, Copy, Default)]
pub struct Declared<'a> {
    pub permissions: Option<&'a Permissions>,
    pub storage: Option<&'a Storage>,
    pub settings: Option<&'a SettingsScope>,
    pub helpers: Option<&'a BTreeMap<String, Helper>>,
    pub contributes: Option<&'a [Contribution]>,
}

impl<'a> Declared<'a> {
    pub fn of(manifest: &'a ModuleManifest) -> Self {
        Self {
            permissions: manifest.permissions.as_ref(),
            storage: manifest.storage.as_ref(),
            settings: manifest.settings.as_ref(),
            helpers: Some(&manifest.helpers),
            contributes: Some(&manifest.contributes),
        }
    }

    /// Whether this asks for anything `installed` was not granted: a permission,
    /// a table or column of the core database, a table to adopt from it, a core
    /// setting to read or write, or a point to answer. A part this declaration
    /// does not state widens nothing. An installed module with no
    /// `permissions` was granted none, one with no `storage` reached none of
    /// the core database and one with no `settings` reaches no setting.
    pub fn widens(&self, installed: &ModuleManifest) -> bool {
        let no_permissions = Permissions::default();
        let granted = installed.permissions.as_ref().unwrap_or(&no_permissions);
        let permissions = self
            .permissions
            .is_some_and(|offered| offered.widens(granted));
        let no_storage = Storage::default();
        let held = installed.storage.as_ref().unwrap_or(&no_storage);
        let storage = self
            .storage
            .is_some_and(|offered| storage_widens(offered, held));
        let settings = self.settings.is_some_and(|offered| {
            offered.writes_beyond(installed.settings.as_ref())
                || offered.reads_beyond(installed.settings.as_ref())
        });
        let points = self
            .contributes
            .is_some_and(|offered| answers_beyond(offered, &installed.contributes));
        permissions || storage || settings || points
    }
}

fn storage_widens(offered: &Storage, held: &Storage) -> bool {
    core_widens(&offered.core, &held.core)
        || offered
            .adopt
            .iter()
            .any(|table| !held.adopt.contains(table))
}

fn answers_beyond(offered: &[Contribution], held: &[Contribution]) -> bool {
    offered.iter().any(|asked| {
        !held
            .iter()
            .any(|answered| answered.point == asked.point && answered.id == asked.id)
    })
}

fn core_widens(offered: &CoreScope, granted: &CoreScope) -> bool {
    let covered = |grants: &[String], entry: &str| {
        grants.iter().any(|grant| grant == entry)
            || entry
                .split_once('.')
                .is_some_and(|(table, _)| grants.iter().any(|grant| grant == table))
    };
    offered
        .read
        .iter()
        .any(|entry| !covered(&granted.read, entry))
        || offered
            .write
            .iter()
            .any(|entry| !covered(&granted.write, entry))
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};

    use super::*;

    fn manifest(extra: Value) -> ModuleManifest {
        let mut base = json!({ "id": "tv.kroma.x", "name": "X", "version": "1.0.0" });
        base.as_object_mut()
            .unwrap()
            .extend(extra.as_object().unwrap().clone());
        serde_json::from_value(base).unwrap()
    }

    fn acquisition() -> ModuleManifest {
        manifest(json!({
            "permissions": { "fs": { "read": ["media"] } },
            "storage": { "core": { "read": ["requests", "users.username"], "write": ["requests"] } },
            "settings": { "read": ["namingCase"] }
        }))
    }

    #[test]
    fn the_same_declaration_widens_nothing() {
        let installed = acquisition();

        assert!(!Declared::of(&installed).widens(&installed));
    }

    #[test]
    fn reading_a_new_account_column_widens_the_declaration() {
        let offered = manifest(json!({
            "storage": { "core": { "read": ["requests", "users.username", "users.email"] } }
        }));

        assert!(Declared::of(&offered).widens(&acquisition()));
    }

    #[test]
    fn a_column_of_a_table_already_read_whole_is_covered() {
        let installed = manifest(json!({ "storage": { "core": { "read": ["users"] } } }));
        let offered = manifest(json!({ "storage": { "core": { "read": ["users.email"] } } }));

        assert!(!Declared::of(&offered).widens(&installed));
    }

    #[test]
    fn a_new_table_write_widens_the_declaration() {
        let offered = manifest(json!({
            "storage": { "core": { "read": ["requests"], "write": ["requests", "downloads"] } }
        }));

        assert!(Declared::of(&offered).widens(&acquisition()));
    }

    #[test]
    fn reaching_the_core_database_widens_a_module_that_had_no_storage() {
        let installed = manifest(json!({}));
        let offered = manifest(json!({ "storage": { "core": { "read": ["users.email"] } } }));

        assert!(Declared::of(&offered).widens(&installed));
        assert!(!Declared::of(&manifest(json!({ "storage": {} }))).widens(&installed));
    }

    #[test]
    fn a_new_setting_widens_a_module_that_declared_its_settings() {
        let offered =
            manifest(json!({ "settings": { "read": ["namingCase"], "write": ["namingCase"] } }));

        assert!(Declared::of(&offered).widens(&acquisition()));
    }

    #[test]
    fn reading_a_new_setting_widens_the_declaration() {
        let offered =
            manifest(json!({ "settings": { "read": ["namingCase", "remoteAccessToken"] } }));

        assert!(Declared::of(&offered).widens(&acquisition()));
    }

    #[test]
    fn a_permissions_block_widens_a_module_that_declared_none() {
        let installed = manifest(json!({}));
        let offered = manifest(json!({
            "permissions": { "net": { "connect": [{ "purpose": "a", "to": ["public", "lan"] }] } }
        }));

        assert!(Declared::of(&offered).widens(&installed));
    }

    #[test]
    fn an_empty_permissions_block_widens_nothing_over_a_module_that_declared_none() {
        let installed = manifest(json!({}));

        assert!(!Declared::of(&manifest(json!({ "permissions": {} }))).widens(&installed));
    }

    #[test]
    fn adopting_a_new_table_widens_the_declaration() {
        let installed = manifest(json!({ "storage": { "adopt": ["indexers"] } }));
        let offered = manifest(json!({ "storage": { "adopt": ["indexers", "download_clients"] } }));

        assert!(Declared::of(&offered).widens(&installed));
        assert!(!Declared::of(&installed).widens(&installed));
    }

    #[test]
    fn answering_a_new_point_widens_the_declaration() {
        let installed = manifest(json!({ "contributes": [{ "point": "importer" }] }));
        let offered = manifest(json!({
            "contributes": [{ "point": "importer", "version": 2 }, { "point": "network-policy" }]
        }));

        assert!(Declared::of(&offered).widens(&installed));
    }

    #[test]
    fn answering_a_point_under_a_new_instance_widens_the_declaration() {
        let installed = manifest(
            json!({ "contributes": [{ "point": "tv.kroma.torrents/client", "id": "a" }] }),
        );
        let offered = manifest(
            json!({ "contributes": [{ "point": "tv.kroma.torrents/client", "id": "b" }] }),
        );

        assert!(Declared::of(&offered).widens(&installed));
    }

    #[test]
    fn a_new_major_or_one_point_fewer_widens_nothing() {
        let installed = manifest(json!({
            "contributes": [{ "point": "importer" }, { "point": "home-row", "id": "airing" }]
        }));
        let offered = manifest(json!({ "contributes": [{ "point": "importer", "version": 2 }] }));

        assert!(!Declared::of(&offered).widens(&installed));
    }

    #[test]
    fn a_row_that_does_not_say_widens_nothing() {
        assert!(!Declared::default().widens(&acquisition()));
    }
}
