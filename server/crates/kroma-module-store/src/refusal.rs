use kroma_module_manifest::EngineRefusal;
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Refusal {
    Schema {
        built: u64,
        speaks: u64,
    },
    Native,
    #[serde(untagged)]
    Engine(EngineRefusal),
}

impl Refusal {
    pub fn reason(&self) -> String {
        match self {
            Self::Schema { built, speaks } => format!(
                "built for manifest schema v{built} (this server speaks v{speaks}); it needs rebuilding"
            ),
            Self::Native => "a native build, which this server no longer runs".to_string(),
            Self::Engine(refusal) => refusal.to_string(),
        }
    }
}
