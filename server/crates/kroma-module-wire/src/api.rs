use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// The routes a module declares with its route attributes, as its generated
/// client calls them. Every schema is a JSON Schema whose `$ref`s point into
/// [`types`](Self::types) as `#/types/<name>`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Api {
    #[serde(default)]
    pub routes: Vec<ApiRoute>,
    #[serde(default)]
    pub types: BTreeMap<String, Value>,
}

/// One route: its handler's name, its method and path as axum mounts them, the
/// permission it requires, and what it takes and answers. No `answer` means it
/// answers no body.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiRoute {
    pub name: String,
    pub method: String,
    pub path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requires: Option<String>,
    #[serde(default)]
    pub params: Vec<ApiParam>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub answer: Option<Value>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ApiParam {
    pub name: String,
    pub schema: Value,
}

impl Api {
    /// `other`'s routes after these, and its types beside them.
    pub fn merge(mut self, other: Api) -> Api {
        self.routes.extend(other.routes);
        self.types.extend(other.types);
        self
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_route_without_a_body_or_an_answer_leaves_them_out() {
        let route = ApiRoute {
            name: "scan".into(),
            method: "POST".into(),
            path: "/scan".into(),
            requires: None,
            params: Vec::new(),
            body: None,
            answer: None,
        };

        let sent = serde_json::to_value(&route).unwrap();

        assert_eq!(
            sent,
            json!({ "name": "scan", "method": "POST", "path": "/scan", "params": [] })
        );
    }

    #[test]
    fn merging_keeps_both_sets_of_routes_in_order() {
        let route = |name: &str| ApiRoute {
            name: name.into(),
            method: "GET".into(),
            path: format!("/{name}"),
            requires: None,
            params: Vec::new(),
            body: None,
            answer: None,
        };
        let first = Api {
            routes: vec![route("a")],
            types: BTreeMap::from([("A".into(), json!({ "type": "string" }))]),
        };
        let second = Api {
            routes: vec![route("b")],
            types: BTreeMap::from([("B".into(), json!({ "type": "number" }))]),
        };

        let merged = first.merge(second);

        assert_eq!(
            merged
                .routes
                .iter()
                .map(|r| r.name.as_str())
                .collect::<Vec<_>>(),
            ["a", "b"]
        );
        assert_eq!(merged.types.len(), 2);
    }
}
