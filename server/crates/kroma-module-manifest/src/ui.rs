use std::collections::BTreeMap;

use kroma_module_wire::TitleKind;
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

use crate::ModuleManifest;

/// The core slots whose entries are actions: menu entries the core draws on
/// every device and runs by calling one of the module's own routes.
pub const ACTION_SLOTS: [&str; 2] = ["title.actions", "episode.actions"];

/// The slots a module fills, by slot name, each with its entries in the order
/// the module lists them.
pub type Ui = BTreeMap<String, Vec<UiEntry>>;

/// One thing a module puts in a slot: a panel is its `id` alone, an action
/// also names its `label` and its `call`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiEntry {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<UiWhen>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requires: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub call: Option<String>,
}

/// The titles an action is offered on. No `kind` offers it on every kind.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct UiWhen {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<Vec<TitleKind>>,
}

/// An entry of an action slot that names its label and a path of the
/// module's own to call.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UiAction {
    pub slot: String,
    pub id: String,
    pub label: String,
    pub icon: Option<String>,
    pub when: Option<UiWhen>,
    pub requires: Option<String>,
    pub call: String,
}

impl UiAction {
    /// Whether this action is offered on a `kind` title.
    pub fn admits(&self, kind: TitleKind) -> bool {
        self.when
            .as_ref()
            .and_then(|when| when.kind.as_ref())
            .is_none_or(|kinds| kinds.contains(&kind))
    }
}

impl ModuleManifest {
    /// Every action this manifest declares, slot by slot, each slot in its
    /// own order. An entry with no label, or whose call is not a plain
    /// absolute path with no query, is left out.
    pub fn actions(&self) -> Vec<UiAction> {
        self.ui
            .iter()
            .filter(|(slot, _)| ACTION_SLOTS.contains(&slot.as_str()))
            .flat_map(|(slot, entries)| entries.iter().filter_map(|entry| action(slot, entry)))
            .collect()
    }
}

pub(crate) fn readable<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Ui, D::Error> {
    Ok(read_ui(Value::deserialize(deserializer)?))
}

/// What this build reads of a `ui` value: each slot with the entries it can
/// read. A slot left with none, or a value that is not an object, reads as
/// absent rather than as an error.
pub fn read_ui(ui: Value) -> Ui {
    let Value::Object(slots) = ui else {
        return Ui::new();
    };
    slots
        .into_iter()
        .filter_map(|(slot, entries)| Some((slot, read_entries(entries)?)))
        .collect()
}

fn read_entries(entries: Value) -> Option<Vec<UiEntry>> {
    let Value::Array(entries) = entries else {
        return None;
    };
    let read: Vec<UiEntry> = entries
        .into_iter()
        .filter_map(|entry| serde_json::from_value(entry).ok())
        .collect();
    (!read.is_empty()).then_some(read)
}

fn action(slot: &str, entry: &UiEntry) -> Option<UiAction> {
    let call = entry.call.as_deref().filter(|call| is_module_path(call))?;
    Some(UiAction {
        slot: slot.to_string(),
        id: entry.id.clone(),
        label: entry.label.clone()?,
        icon: entry.icon.clone(),
        when: entry.when.clone(),
        requires: entry.requires.clone(),
        call: call.to_string(),
    })
}

fn is_module_path(call: &str) -> bool {
    call.starts_with('/')
        && !call.contains(['?', '#'])
        && !call.split('/').any(|segment| segment == "..")
        && !call.chars().any(|c| c.is_whitespace() || c.is_control())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn filling(ui: serde_json::Value) -> ModuleManifest {
        serde_json::from_value(json!({
            "id": "tv.kroma.subs", "name": "Subs", "version": "1.0.0", "ui": ui,
        }))
        .unwrap()
    }

    fn find_subtitles() -> serde_json::Value {
        json!({
            "id": "find-subtitles",
            "label": "actions.findSubtitles",
            "icon": "subtitles",
            "when": { "kind": ["movie", "episode"] },
            "requires": "settings.manage",
            "call": "/actions/find-subtitles",
        })
    }

    #[test]
    fn a_manifest_without_ui_reads_as_before_and_writes_no_section() {
        let plain: ModuleManifest =
            serde_json::from_str(r#"{ "id": "a", "name": "A", "version": "1.0.0" }"#).unwrap();

        assert!(plain.ui.is_empty());
        assert!(serde_json::to_value(&plain).unwrap().get("ui").is_none());
    }

    #[test]
    fn a_panel_only_ui_reads_and_declares_no_action() {
        let manifest = filling(json!({ "requests.detail": [{ "id": "search" }] }));

        assert_eq!(manifest.ui["requests.detail"][0].id, "search");
        assert!(manifest.actions().is_empty());
    }

    #[test]
    fn an_action_entry_reads_every_field_it_names() {
        let manifest = filling(json!({ "title.actions": [find_subtitles()] }));

        assert_eq!(
            manifest.actions(),
            [UiAction {
                slot: "title.actions".into(),
                id: "find-subtitles".into(),
                label: "actions.findSubtitles".into(),
                icon: Some("subtitles".into()),
                when: Some(UiWhen {
                    kind: Some(vec![TitleKind::Movie, TitleKind::Episode]),
                }),
                requires: Some("settings.manage".into()),
                call: "/actions/find-subtitles".into(),
            }]
        );
    }

    #[test]
    fn a_ui_reads_back_as_itself() {
        let manifest = filling(json!({ "episode.actions": [find_subtitles()] }));

        let written = serde_json::to_value(&manifest).unwrap();

        assert_eq!(
            written["ui"],
            json!({ "episode.actions": [find_subtitles()] })
        );
    }

    #[test]
    fn several_actions_keep_the_order_their_slot_lists_them_in() {
        let manifest = filling(json!({ "title.actions": [
            { "id": "b", "label": "b", "call": "/b" },
            { "id": "a", "label": "a", "call": "/a" },
        ] }));

        let ids: Vec<String> = manifest.actions().into_iter().map(|a| a.id).collect();

        assert_eq!(ids, ["b", "a"]);
    }

    #[test]
    fn an_entry_of_a_panel_slot_is_never_an_action() {
        let manifest = filling(json!({ "requests.detail": [find_subtitles()] }));

        assert!(manifest.actions().is_empty());
    }

    #[test]
    fn an_action_missing_its_label_or_a_plain_call_is_left_out() {
        let manifest = filling(json!({ "title.actions": [
            { "id": "no-label", "call": "/x" },
            { "id": "no-call", "label": "x" },
            { "id": "relative", "label": "x", "call": "x" },
            { "id": "query", "label": "x", "call": "/x?y=1" },
            { "id": "fragment", "label": "x", "call": "/x#y" },
            { "id": "parent", "label": "x", "call": "/x/../y" },
            { "id": "spaced", "label": "x", "call": "/x y" },
            { "id": "kept", "label": "x", "call": "/x" },
        ] }));

        let ids: Vec<String> = manifest.actions().into_iter().map(|a| a.id).collect();

        assert_eq!(ids, ["kept"]);
    }

    #[test]
    fn an_action_with_no_kind_is_offered_on_every_kind() {
        let manifest = filling(json!({ "title.actions": [
            { "id": "any", "label": "x", "call": "/x" },
            { "id": "open", "label": "x", "call": "/x", "when": {} },
        ] }));

        let actions = manifest.actions();

        for kind in [TitleKind::Movie, TitleKind::Show, TitleKind::Episode] {
            assert!(actions.iter().all(|action| action.admits(kind)));
        }
    }

    #[test]
    fn an_action_limited_to_kinds_refuses_the_others() {
        let manifest = filling(json!({ "title.actions": [find_subtitles()] }));

        let action = &manifest.actions()[0];

        assert!(action.admits(TitleKind::Movie));
        assert!(action.admits(TitleKind::Episode));
        assert!(!action.admits(TitleKind::Show));
    }

    #[test]
    fn a_ui_this_build_cannot_read_leaves_the_module_readable() {
        let shapes = [json!("title.actions"), json!({ "title.actions": "find" }), json!(null)];

        let read: Vec<usize> = shapes.into_iter().map(|ui| filling(ui).ui.len()).collect();

        assert_eq!(read, [0, 0, 0]);
    }

    #[test]
    fn an_entry_this_build_cannot_read_is_left_out_and_the_others_kept() {
        let manifest = filling(json!({ "title.actions": [
            { "id": "later", "label": "x", "call": "/x", "when": { "kind": ["season"] } },
            find_subtitles(),
        ] }));

        let ids: Vec<String> = manifest.actions().into_iter().map(|a| a.id).collect();

        assert_eq!(ids, ["find-subtitles"]);
    }
}
