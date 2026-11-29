//! Reading the JSON a model writes.

use serde::de::DeserializeOwned;

const ESCAPES: &str = "\"\\/bfnrtu";

/// `json` read as a `T` once every backslash that opens no JSON escape is
/// dropped: a model writes `l\'aventure` for `l'aventure`, which JSON refuses.
/// Valid JSON reads the same as it would through `serde_json::from_str`.
pub fn from_model_json<T: DeserializeOwned>(json: &str) -> serde_json::Result<T> {
    serde_json::from_str(&without_stray_backslashes(json))
}

fn without_stray_backslashes(json: &str) -> String {
    let mut out = String::with_capacity(json.len());
    let mut chars = json.chars();
    while let Some(c) = chars.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        if let Some(next) = chars.next() {
            if ESCAPES.contains(next) {
                out.push(c);
            }
            out.push(next);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::from_model_json;

    #[test]
    fn a_backslash_before_an_apostrophe_is_dropped() {
        let read: Value = from_model_json(r#"{"profile":"l\'aventure, Cocteau\'s \_dreams\_"}"#)
            .unwrap();

        assert_eq!(read, json!({ "profile": "l'aventure, Cocteau's _dreams_" }));
    }

    #[test]
    fn every_json_escape_reads_as_json_reads_it() {
        let reply = r#"{"t":"a\"b\\c\/d\né\\'"}"#;

        let read: Value = from_model_json(reply).unwrap();

        assert_eq!(read, serde_json::from_str::<Value>(reply).unwrap());
    }

    #[test]
    fn a_reply_ending_on_a_backslash_is_still_refused_when_it_is_not_json() {
        assert!(from_model_json::<Value>(r#"{"t":"open\"#).is_err());
    }
}
