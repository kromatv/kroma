use serde_json::Value;

use crate::context::Context;
use crate::definition::{Definition, Field};
use crate::{IndexerConfig, Release};

use super::fields::{releases, Node};
use super::json_value::{json_get, json_scalar_string};

/// Parse a JSON search response into releases (Cardigann `response: type: json`).
/// Row/field selectors are dotted JSON paths (`$.data.torrents`, `results`,
/// `foo[0].bar`); `text` templates and filters work exactly as for HTML.
pub fn parse_json(
    def: &Definition,
    cfg: &IndexerConfig,
    body: &str,
) -> anyhow::Result<Vec<Release>> {
    let root: Value = serde_json::from_str(body)?;
    releases(def, cfg, |rows| {
        let matched = matched_rows(&root, rows);
        match def.search.rows.attribute.as_deref() {
            Some(attr) => matched
                .iter()
                .flat_map(|el| nested_rows(el, attr))
                .collect(),
            None => matched.iter().map(|value| JsonNode::alone(value)).collect(),
        }
    })
}

#[derive(Clone)]
struct JsonNode<'a> {
    value: &'a Value,
    parent: Option<&'a Value>,
}

impl<'a> JsonNode<'a> {
    fn alone(value: &'a Value) -> Self {
        JsonNode {
            value,
            parent: None,
        }
    }
}

impl Node for JsonNode<'_> {
    // A `..` prefix starts from the element that `rows.attribute` expanded.
    fn find(&self, selector: &str, _: &Context) -> Option<Self> {
        let selector = selector.trim();
        let found = match selector.strip_prefix("..") {
            Some(path) => json_get(self.parent?, path.trim_start_matches('.')),
            None => json_get(self.value, selector),
        };
        found.map(JsonNode::alone)
    }

    fn text(&self, _: &Field) -> String {
        json_scalar_string(self.value)
    }

    fn is_case(&self, key: &str, _: &Context) -> bool {
        json_scalar_string(self.value) == key
    }
}

fn matched_rows<'a>(root: &'a Value, selector: &str) -> Vec<&'a Value> {
    match json_get(root, selector) {
        Some(Value::Array(items)) => items.iter().collect(),
        Some(object @ Value::Object(_)) => vec![object],
        _ => Vec::new(),
    }
}

// YTS lists movies, each with its own array of torrents: `rows.attribute` names
// that array, and each of its items is a row.
fn nested_rows<'a>(parent: &'a Value, attr: &str) -> Vec<JsonNode<'a>> {
    let items = match json_get(parent, attr) {
        Some(Value::Array(items)) => items.iter().collect(),
        Some(single) => vec![single],
        None => Vec::new(),
    };
    items
        .into_iter()
        .map(|value| JsonNode {
            value,
            parent: Some(parent),
        })
        .collect()
}

#[cfg(test)]
mod tests;
