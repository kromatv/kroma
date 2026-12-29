//! Connectors that expose KROMA's data to a model as callable tools, on the
//! vendor-neutral [`ToolBox`](crate::infra::llm::ToolBox) foundation.

mod budget;
mod languages;
mod reply;
mod suggest;
mod tools;

pub use budget::{localized_reply_budget, reply_budget};
pub use languages::{in_each_language, text_shape};
pub use reply::{from_model_json, Question};
pub use suggest::{covers, regenerate, suggest_for};
pub use tools::CatalogTools;
