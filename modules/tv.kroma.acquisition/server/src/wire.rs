//! What a route takes or answers that `#[derive(kroma::Wire)]` cannot
//! describe: a type from another crate, and a tagged union.

use std::any::type_name;

use kroma::domain::RequestKind;
use kroma::{Types, Wire};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::search::SearchScope;

/// A value whose type another crate owns, the scene's rules and verdicts or
/// the core's search view. The generated client reads it as `unknown`, and the
/// UI parses it with the schema its owner publishes.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Opaque<T>(pub T);

impl<T> Wire for Opaque<T> {
    fn schema(types: &mut Types) -> Value {
        Value::schema(types)
    }
}

/// A request kind as a route answers it: `movie` or `show`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Kind(pub RequestKind);

impl Wire for Kind {
    fn schema(_: &mut Types) -> Value {
        json!({ "enum": ["movie", "show"] })
    }
}

impl Wire for SearchScope {
    fn schema(types: &mut Types) -> Value {
        types.named("SearchScope", type_name::<Self>(), |_| {
            json!({ "anyOf": [
                tagged("all", &[]),
                tagged("movie", &[]),
                tagged("season", &["season"]),
                tagged("episode", &["season", "episode"]),
            ] })
        })
    }
}

fn tagged(kind: &str, numbers: &[&str]) -> Value {
    let mut properties = json!({ "kind": { "enum": [kind] } });
    for name in numbers {
        properties[*name] = json!({ "type": "integer" });
    }
    let mut required = vec!["kind"];
    required.extend_from_slice(numbers);
    json!({ "type": "object", "properties": properties, "required": required })
}

/// What a route that changes something answers: whether it did.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
pub struct Acknowledged {
    pub ok: bool,
}

/// What a grab answers: the download it queued.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
pub struct Queued {
    pub id: String,
}

#[cfg(test)]
mod tests;
