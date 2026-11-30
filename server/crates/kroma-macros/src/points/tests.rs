mod expansion;
mod lookup;
mod problems;

use serde_json::{Value, json};

use super::*;

const DEFINER: &str = "test.kroma.sample";

fn expand(points: Value, types: Value) -> String {
    let file = json!({ "definer": DEFINER, "points": points, "types": types });
    expansion(&file.to_string(), DEFINER)
}

fn one_method(method: Value) -> Value {
    json!({ "job": { "version": 1, "revision": 1, "answers": "one", "methods": { "run": method } } })
}

fn job_types() -> Value {
    json!({ "Job": { "fields": { "id": "string" } } })
}

fn compact(code: &str) -> String {
    code.split_whitespace().collect()
}
