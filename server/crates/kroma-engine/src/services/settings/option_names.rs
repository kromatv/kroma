use serde::Serialize;

/// What a select's options are codes of, so a client can show each by its name
/// in the reader's language. An option that is not such a code is shown as is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum OptionNames {
    Region,
    Language,
}
