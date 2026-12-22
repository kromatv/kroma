//! The bytes this crate and `packages/seal` are both held to.

use std::fs;

use serde_json::Value;

const VECTORS: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../packages/seal/vectors.json"
);

pub(crate) fn vectors(pointer: &str) -> String {
    let all: Value = serde_json::from_str(&fs::read_to_string(VECTORS).unwrap()).unwrap();
    all.pointer(pointer).unwrap().as_str().unwrap().to_string()
}
