//! Reading the JSON a model writes.

use std::fmt::Display;

use serde::de::DeserializeOwned;

use crate::infra::llm::LlmClient;

const ESCAPES: &str = "\"\\/bfnrtu";

/// One question to a model whose reply has to be read by the caller.
pub struct Question<'a> {
    pub llm: &'a dyn LlmClient,
    pub system: &'a str,
    pub user: &'a str,
    pub max_tokens: u32,
}

impl Question<'_> {
    /// What `read` makes of the reply. A reply it refuses is asked for once
    /// more, because a model seldom breaks its JSON twice in a row, and the
    /// inner result is what became of the last one. The outer `Err` is a request
    /// that failed, which is not made again.
    pub fn read_with<T, E: Display>(
        &self,
        read: impl Fn(&str) -> Result<T, E>,
    ) -> anyhow::Result<Result<T, E>> {
        let refused = match read(&self.asked()?) {
            Err(problem) => problem,
            found => return Ok(found),
        };
        tracing::info!(target: "llm", "asking the model again: {refused}");
        Ok(read(&self.asked()?))
    }

    fn asked(&self) -> anyhow::Result<String> {
        self.llm.complete(self.system, self.user, self.max_tokens)
    }
}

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
