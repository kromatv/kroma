//! The evaluation context for definition templates and filters.

use std::collections::HashMap;

use crate::definition::{Definition, TextEncoding};
use crate::IndexerConfig;

#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    Str(String),
    Bool(bool),
    List(Vec<String>),
    Nil,
}

impl Value {
    /// Go-template truthiness.
    pub fn truthy(&self) -> bool {
        match self {
            Value::Str(s) => !s.is_empty(),
            Value::Bool(b) => *b,
            Value::List(l) => !l.is_empty(),
            Value::Nil => false,
        }
    }

    pub fn render(&self) -> String {
        match self {
            Value::Str(s) => s.clone(),
            Value::Bool(true) => "True".to_string(),
            Value::Bool(false) => String::new(),
            Value::List(l) => l.join(" "),
            Value::Nil => String::new(),
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct Context {
    pub keywords: String,
    pub categories: Vec<String>,
    pub config: HashMap<String, Value>,
    pub query: HashMap<String, String>,
    pub result: HashMap<String, String>,
    pub dot: Option<Value>,
    pub encoding: TextEncoding,
}

impl Context {
    /// Definition settings overlaid with the admin-entered [`IndexerConfig`].
    pub fn with_config(def: &Definition, cfg: &IndexerConfig) -> Self {
        let mut config = HashMap::new();
        for s in &def.settings {
            let raw = cfg
                .settings
                .get(&s.name)
                .cloned()
                .or_else(|| s.default.clone());
            let value = match s.kind.as_str() {
                "checkbox" => Value::Bool(matches!(
                    raw.as_deref(),
                    Some("true") | Some("1") | Some("yes") | Some("on")
                )),
                // info_* settings are display-only.
                k if k.starts_with("info") => continue,
                _ => Value::Str(raw.unwrap_or_default()),
            };
            config.insert(s.name.clone(), value);
        }
        // Templates always expect the site link as `.Config.sitelink`.
        config.insert("sitelink".to_string(), Value::Str(cfg.base_url.clone()));
        Context {
            config,
            encoding: def.encoding,
            ..Default::default()
        }
    }

    /// `[]` is the bare dot; unknown paths resolve to [`Value::Nil`].
    pub fn resolve(&self, path: &[&str]) -> Value {
        match path {
            [] => self.dot.clone().unwrap_or(Value::Nil),
            [name] => self.own_value(name),
            [space, key] => self.value_in(space, key),
            _ => Value::Nil,
        }
    }

    fn own_value(&self, name: &str) -> Value {
        match name {
            "True" => Value::Bool(true),
            "False" => Value::Bool(false),
            "Keywords" => Value::Str(self.keywords.clone()),
            "Categories" => Value::List(self.categories.clone()),
            _ => Value::Nil,
        }
    }

    fn value_in(&self, space: &str, key: &str) -> Value {
        match space {
            "Config" => self.config.get(key).cloned().unwrap_or(Value::Nil),
            "Query" => text_at(&self.query, key),
            "Result" => text_at(&self.result, key),
            "Today" if key == "Year" => Value::Str(chrono::Utc::now().format("%Y").to_string()),
            _ => Value::Nil,
        }
    }
}

fn text_at(texts: &HashMap<String, String>, key: &str) -> Value {
    texts.get(key).cloned().map_or(Value::Nil, Value::Str)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_list_value_is_truthy_only_when_it_has_members_and_renders_space_joined() {
        assert!(Value::List(vec!["a".into(), "b".into()]).truthy());
        assert!(!Value::List(Vec::new()).truthy());
        assert_eq!(
            Value::List(vec!["100".into(), "200".into()]).render(),
            "100 200"
        );
        assert_eq!(Value::List(Vec::new()).render(), "");
    }

    #[test]
    fn a_path_the_context_does_not_model_resolves_to_nil_rather_than_panicking() {
        let ctx = Context {
            keywords: "kw".into(),
            ..Context::default()
        };
        assert_eq!(ctx.resolve(&["Keywords"]), Value::Str("kw".into()));
        assert_eq!(ctx.resolve(&["Config", "sitelink", "extra"]), Value::Nil);
        assert_eq!(ctx.resolve(&["Settings", "sitelink"]), Value::Nil);
        assert_eq!(ctx.resolve(&["Whatever"]), Value::Nil);
        assert_eq!(ctx.resolve(&[]), Value::Nil);
    }

    #[test]
    fn a_boolean_is_written_so_that_only_true_reads_back_as_true() {
        let written = [true, false].map(|b| Value::Str(Value::Bool(b).render()));

        assert_eq!(written.clone().map(|value| value.truthy()), [true, false]);
        assert_eq!(written[0].render(), "True");
    }

    #[test]
    fn the_two_constants_are_the_booleans_they_name() {
        let ctx = Context::default();

        assert_eq!(ctx.resolve(&["True"]), Value::Bool(true));
        assert_eq!(ctx.resolve(&["False"]), Value::Bool(false));
    }

    #[test]
    fn today_knows_its_year_and_nothing_else() {
        let ctx = Context::default();
        let year = chrono::Utc::now().format("%Y").to_string();

        assert_eq!(ctx.resolve(&["Today", "Year"]), Value::Str(year));
        assert_eq!(ctx.resolve(&["Today", "Month"]), Value::Nil);
    }
}
