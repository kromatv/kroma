use kroma_module_manifest::EngineRefusal;
use serde::Serialize;

use crate::signature::SignatureProblem;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Refusal {
    Schema {
        built: u64,
        speaks: u64,
    },
    Native,
    Signature {
        problem: SignatureProblem,
    },
    /// Other modules need another version of this one.
    Needed {
        by: Vec<String>,
    },
    #[serde(untagged)]
    Engine(#[serde(with = "EngineKind")] EngineRefusal),
}

#[derive(Serialize)]
#[serde(remote = "EngineRefusal", tag = "kind", rename_all = "camelCase")]
enum EngineKind {
    #[serde(rename = "unknownEngine")]
    Unknown { engine: String },
    #[serde(rename = "engine", rename_all = "camelCase")]
    Unsatisfied {
        engine: String,
        range: String,
        server_version: String,
    },
    Interface { built: String, implements: String },
    CoreSchema { needs: String, has: u32 },
    CoreTable {
        table: String,
        built: u32,
        changed: u32,
    },
}

impl From<EngineRefusal> for Refusal {
    fn from(refusal: EngineRefusal) -> Self {
        Self::Engine(refusal)
    }
}

impl Refusal {
    pub fn reason(&self) -> String {
        match self {
            Self::Schema { built, speaks } => format!(
                "built for manifest schema v{built} (this server speaks v{speaks}); it needs rebuilding"
            ),
            Self::Native => "a native build, which this server no longer runs".to_string(),
            Self::Signature { problem } => problem.to_string(),
            Self::Needed { by } => format!("not the version {} needs", by.join(", ")),
            Self::Engine(refusal) => refusal.to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{json, to_value};

    use super::*;

    #[test]
    fn a_client_reads_what_is_missing_by_its_kind() {
        let engine = Refusal::from(EngineRefusal::Unsatisfied {
            engine: "server".into(),
            range: ">=9".into(),
            server_version: "0.1.41".into(),
        });
        let unknown = Refusal::from(EngineRefusal::Unknown {
            engine: "gpu".into(),
        });
        let unsigned = Refusal::Signature {
            problem: SignatureProblem::Unsigned,
        };
        let needed = Refusal::Needed {
            by: vec!["Remote".into()],
        };

        assert_eq!(
            [engine, unknown, Refusal::Native, unsigned, needed].map(|r| to_value(r).unwrap()),
            [
                json!({ "kind": "engine", "engine": "server", "range": ">=9", "serverVersion": "0.1.41" }),
                json!({ "kind": "unknownEngine", "engine": "gpu" }),
                json!({ "kind": "native" }),
                json!({ "kind": "signature", "problem": "unsigned" }),
                json!({ "kind": "needed", "by": ["Remote"] }),
            ]
        );
    }

    #[test]
    fn a_core_table_that_changed_is_named() {
        let table = Refusal::from(EngineRefusal::CoreTable {
            table: "items".into(),
            built: 80,
            changed: 90,
        });

        assert_eq!(
            to_value(&table).unwrap(),
            json!({ "kind": "coreTable", "table": "items", "built": 80, "changed": 90 })
        );
        assert!(table.reason().contains("reads items as core schema 80"));
    }
}
