//! The settings a module declares under `config`, and the values each admits.

use std::collections::BTreeSet;

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Number, Value};

use crate::ConfigField;

#[cfg(test)]
mod tests;

/// One setting a module declares under `config`: the field an engine's add form
/// is drawn from, plus the bounds of a number and a line of help. The host draws
/// it on the module's admin page and keeps its value in the core settings under
/// `<module id>/<key>`.
///
/// `default` stays the field's string (`"10"`, `"true"`) so a server that reads
/// `config` as plain fields still parses the manifest.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfigSetting {
    #[serde(flatten)]
    pub field: ConfigField,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min: Option<Number>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max: Option<Number>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub help: Option<String>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    String,
    Number,
    Bool,
    Select,
}

const KINDS: [(&str, Kind); 4] = [
    ("string", Kind::String),
    ("number", Kind::Number),
    ("bool", Kind::Bool),
    ("select", Kind::Select),
];

impl Kind {
    fn of(name: &str) -> Option<Self> {
        KINDS
            .iter()
            .find(|(named, _)| *named == name)
            .map(|(_, kind)| *kind)
    }

    fn read(self, raw: &str) -> Option<Value> {
        match self {
            Self::String | Self::Select => Some(Value::String(raw.to_string())),
            Self::Bool => raw.parse().ok().map(Value::Bool),
            Self::Number => number(raw).map(Value::Number),
        }
    }
}

fn number(raw: &str) -> Option<Number> {
    raw.parse::<i64>()
        .ok()
        .map(Number::from)
        .or_else(|| raw.parse::<f64>().ok().and_then(Number::from_f64))
}

fn is_key(key: &str) -> bool {
    let mut chars = key.chars();
    chars.next().is_some_and(|c| c.is_ascii_lowercase()) && chars.all(|c| c.is_ascii_alphanumeric())
}

fn bound(number: Option<&Number>) -> Option<f64> {
    number.and_then(Number::as_f64)
}

impl ConfigSetting {
    pub fn key(&self) -> &str {
        &self.field.key
    }

    pub fn is_secret(&self) -> bool {
        self.field.secret
    }

    /// The declared default as the value it stands for: `"10"` is the number 10.
    pub fn default_value(&self) -> Option<Value> {
        Kind::of(&self.field.kind)?.read(self.field.default.as_deref()?)
    }

    /// Whether `value` is one this setting may hold: its type, within its bounds,
    /// among its options.
    pub fn admits(&self, value: &Value) -> bool {
        match (Kind::of(&self.field.kind), value) {
            (Some(Kind::String), Value::String(_)) | (Some(Kind::Bool), Value::Bool(_)) => true,
            (Some(Kind::Number), Value::Number(n)) => self.within(n),
            (Some(Kind::Select), Value::String(s)) => self.field.options.contains(s),
            _ => false,
        }
    }

    fn within(&self, n: &Number) -> bool {
        let Some(n) = n.as_f64() else {
            return false;
        };
        bound(self.min.as_ref()).is_none_or(|min| n >= min)
            && bound(self.max.as_ref()).is_none_or(|max| n <= max)
    }

    fn inverted(&self) -> bool {
        match (bound(self.min.as_ref()), bound(self.max.as_ref())) {
            (Some(min), Some(max)) => min > max,
            _ => false,
        }
    }

    fn problem(&self) -> Option<String> {
        let key = self.key();
        if !is_key(key) {
            return Some(format!(
                "\"{key}\" is not a setting key: a lowercase letter, then letters and digits"
            ));
        }
        let Some(kind) = Kind::of(&self.field.kind) else {
            return Some(format!(
                "{key}: type \"{}\" is none of string, number, bool, select",
                self.field.kind
            ));
        };
        self.shape_problem(kind)
            .or_else(|| self.default_problem(kind))
            .map(|what| format!("{key}: {what}"))
    }

    fn shape_problem(&self, kind: Kind) -> Option<&'static str> {
        let bounded = self.min.is_some() || self.max.is_some();
        let secret = self.field.secret;
        [
            (
                kind == Kind::Select && self.field.options.is_empty(),
                "a select lists its options",
            ),
            (
                kind != Kind::Number && bounded,
                "only a number has a min or a max",
            ),
            (self.inverted(), "min is above max"),
            (
                secret && kind != Kind::String,
                "only a string can be secret",
            ),
            (
                secret && self.field.default.is_some(),
                "a secret has no default: the manifest is public",
            ),
        ]
        .into_iter()
        .find_map(|(broken, what)| broken.then_some(what))
    }

    fn default_problem(&self, kind: Kind) -> Option<&'static str> {
        let raw = self.field.default.as_deref()?;
        match kind.read(raw) {
            Some(value) if self.admits(&value) => None,
            Some(_) => Some("the default is outside its bounds or its options"),
            None => Some("the default does not read as its type"),
        }
    }
}

fn problem_in(settings: &[ConfigSetting]) -> Option<String> {
    let mut seen = BTreeSet::new();
    settings.iter().find_map(|setting| {
        if seen.insert(setting.key()) {
            setting.problem()
        } else {
            Some(format!("{} is declared twice", setting.key()))
        }
    })
}

pub(crate) fn checked<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<ConfigSetting>, D::Error> {
    let settings = Option::<Vec<ConfigSetting>>::deserialize(deserializer)?.unwrap_or_default();
    match problem_in(&settings) {
        Some(problem) => Err(serde::de::Error::custom(format!("config: {problem}"))),
        None => Ok(settings),
    }
}
