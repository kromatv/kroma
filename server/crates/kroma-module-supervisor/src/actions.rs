//! The actions installed modules declare, and the catalogs their labels are
//! rendered from.

use std::sync::Arc;

use kroma_module_manifest::UiAction;

use super::Supervisor;

/// The actions one installed module declares, in its manifest's order, with
/// the catalogs its bundle ships as `(language, JSON)`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ModuleActions {
    pub module_id: String,
    pub actions: Vec<UiAction>,
    pub catalogs: Vec<(String, String)>,
}

impl Supervisor {
    /// Every installed module that declares an action, by module id, whether
    /// it runs or not. Cached with the manifests and dropped with them.
    pub fn ui_actions(&self) -> Arc<Vec<ModuleActions>> {
        super::manifests::cached(&self.actions_cache, || {
            let mut declared: Vec<ModuleActions> = self
                .installed_manifests()
                .into_iter()
                .filter_map(|manifest| self.declared_actions(&manifest.id, manifest.actions()))
                .collect();
            declared.sort_by(|a, b| a.module_id.cmp(&b.module_id));
            declared
        })
    }

    fn declared_actions(&self, id: &str, actions: Vec<UiAction>) -> Option<ModuleActions> {
        (!actions.is_empty()).then(|| ModuleActions {
            module_id: id.to_string(),
            actions,
            catalogs: self.catalogs_of(id),
        })
    }
}

#[cfg(test)]
mod tests {
    use crate::test_support::{install, ship_catalogs, supervisor};

    const FIND: &str = r#""ui": { "title.actions": [{ "id": "find", "label": "actions.find", "call": "/find" }] }"#;
    const PANEL: &str = r#""ui": { "requests.detail": [{ "id": "search" }] }"#;

    #[test]
    fn a_module_declaring_actions_hands_over_its_actions_and_every_catalog_it_ships() {
        let dir = kroma_testing::temp_dir("ui-actions");
        install(dir.path(), "com.example.subs", FIND);
        ship_catalogs(
            dir.path(),
            "com.example.subs",
            &[
                ("fr", r#"{ "actions.find": "Chercher" }"#),
                ("en", r#"{ "actions.find": "Find" }"#),
            ],
        );
        install(dir.path(), "com.example.panel", PANEL);
        let sup = supervisor(dir.path());

        let declared = sup.ui_actions();

        assert_eq!(declared.len(), 1);
        assert_eq!(declared[0].module_id, "com.example.subs");
        assert_eq!(declared[0].actions[0].call, "/find");
        let codes: Vec<&str> = declared[0]
            .catalogs
            .iter()
            .map(|(code, _)| code.as_str())
            .collect();
        assert_eq!(codes, ["en", "fr"]);
    }

    #[test]
    fn the_modules_come_in_the_order_of_their_ids() {
        let dir = kroma_testing::temp_dir("ui-actions-order");
        install(dir.path(), "com.example.b", FIND);
        install(dir.path(), "com.example.a", FIND);
        let sup = supervisor(dir.path());

        let ids: Vec<String> = sup
            .ui_actions()
            .iter()
            .map(|m| m.module_id.clone())
            .collect();

        assert_eq!(ids, ["com.example.a", "com.example.b"]);
    }

    #[test]
    fn the_declared_actions_are_read_again_once_the_manifests_are_dropped() {
        let dir = kroma_testing::temp_dir("ui-actions-cache");
        let sup = supervisor(dir.path());
        assert!(sup.ui_actions().is_empty());

        install(dir.path(), "com.example.subs", FIND);
        assert!(sup.ui_actions().is_empty(), "still cached");
        sup.invalidate_manifests();

        assert_eq!(sup.ui_actions().len(), 1);
    }
}
