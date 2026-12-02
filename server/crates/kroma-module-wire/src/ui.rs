//! What the core sends a module's action route when a viewer runs one of its
//! menu entries, and what the route answers.

use std::collections::BTreeMap;

use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::Value;

/// The kind of title an action runs on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TitleKind {
    Movie,
    Show,
    Episode,
}

/// The body of the POST an action's `call` route receives: the slot it was
/// drawn in and the title it runs on, an item id for a movie or an episode,
/// a show id for a show.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ActionCall {
    pub slot: String,
    pub kind: TitleKind,
    pub id: String,
}

/// What an action route answers: a message for the viewer, a path to open,
/// or a request to read the title again.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ActionResult {
    Notice(ActionNotice),
    Open(String),
    #[serde(serialize_with = "always_true", deserialize_with = "only_true")]
    Refresh,
}

/// A key of the module's own catalogs, with the values its message
/// interpolates.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ActionNotice {
    pub key: String,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub params: BTreeMap<String, Value>,
}

impl ActionResult {
    /// Shows the module's message `key` to the viewer.
    pub fn notice(key: impl Into<String>) -> Self {
        Self::Notice(ActionNotice {
            key: key.into(),
            params: BTreeMap::new(),
        })
    }

    /// Takes the viewer to `path`, a core or module page.
    pub fn open(path: impl Into<String>) -> Self {
        Self::Open(path.into())
    }

    pub fn refresh() -> Self {
        Self::Refresh
    }

    /// A notice whose message reads `value` as `name`. Changes nothing on an
    /// answer that is not a notice, and a value with no JSON form is `null`.
    pub fn with(mut self, name: &str, value: impl Serialize) -> Self {
        if let Self::Notice(notice) = &mut self {
            let value = serde_json::to_value(value).unwrap_or_default();
            notice.params.insert(name.to_string(), value);
        }
        self
    }
}

fn always_true<S: Serializer>(serializer: S) -> Result<S::Ok, S::Error> {
    serializer.serialize_bool(true)
}

fn only_true<'de, D: Deserializer<'de>>(deserializer: D) -> Result<(), D::Error> {
    if bool::deserialize(deserializer)? {
        return Ok(());
    }
    Err(serde::de::Error::custom("refresh is only ever true"))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_call_names_its_kind_in_lowercase() {
        let call = ActionCall {
            slot: "title.actions".into(),
            kind: TitleKind::Episode,
            id: "e1".into(),
        };

        let sent = serde_json::to_value(&call).unwrap();

        assert_eq!(
            sent,
            json!({ "slot": "title.actions", "kind": "episode", "id": "e1" })
        );
    }

    #[test]
    fn a_notice_carries_its_key_and_each_value_it_was_given() {
        let result = ActionResult::notice("actions.found")
            .with("count", 3)
            .with("title", "Dune");

        let sent = serde_json::to_value(&result).unwrap();

        assert_eq!(
            sent,
            json!({ "notice": { "key": "actions.found", "params": { "count": 3, "title": "Dune" } } })
        );
    }

    #[test]
    fn a_notice_with_no_value_sends_no_params() {
        let sent = serde_json::to_value(ActionResult::notice("actions.done")).unwrap();

        assert_eq!(sent, json!({ "notice": { "key": "actions.done" } }));
    }

    #[test]
    fn open_names_its_path_and_refresh_is_true() {
        let open = serde_json::to_value(ActionResult::open("/movies/m1")).unwrap();
        let refresh = serde_json::to_value(ActionResult::refresh()).unwrap();

        assert_eq!(open, json!({ "open": "/movies/m1" }));
        assert_eq!(refresh, json!({ "refresh": true }));
    }

    #[test]
    fn a_value_added_to_an_answer_that_is_not_a_notice_changes_nothing() {
        let result = ActionResult::open("/movies/m1").with("count", 3);

        assert_eq!(result, ActionResult::open("/movies/m1"));
    }

    #[test]
    fn every_answer_reads_back_as_itself() {
        let answers = [
            ActionResult::notice("actions.found").with("count", 3),
            ActionResult::open("/movies/m1"),
            ActionResult::refresh(),
        ];

        for answer in answers {
            let text = serde_json::to_string(&answer).unwrap();
            assert_eq!(serde_json::from_str::<ActionResult>(&text).unwrap(), answer);
        }
    }

    #[test]
    fn a_refresh_that_is_false_is_not_an_answer() {
        let read = serde_json::from_str::<ActionResult>(r#"{ "refresh": false }"#);

        assert!(read.is_err());
    }
}
