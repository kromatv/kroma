//! The bytes this crate and the licence service are both held to.

use serde_json::Value;

use crate::{decode, Identity};

const VECTORS: &str = include_str!("../vectors.json");

fn at(pointer: &str) -> Value {
    let all: Value = serde_json::from_str(VECTORS).unwrap();
    all.pointer(pointer).unwrap().clone()
}

pub(crate) fn text(pointer: &str) -> String {
    at(pointer).as_str().unwrap().to_owned()
}

pub(crate) fn number(pointer: &str) -> u64 {
    at(pointer).as_u64().unwrap()
}

pub(crate) fn identity(name: &str) -> Identity {
    Identity::from_seed(&decode(&text(&format!("/{name}/seed"))).unwrap()).unwrap()
}
