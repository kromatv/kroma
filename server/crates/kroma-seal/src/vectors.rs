//! The bytes this crate and `packages/seal` are both held to.

use serde_json::Value;

const VECTORS: &str = include_str!("../../../../packages/seal/vectors.json");

pub(crate) fn vectors(pointer: &str) -> String {
    let all: Value = serde_json::from_str(VECTORS).unwrap();
    all.pointer(pointer).unwrap().as_str().unwrap().to_string()
}
