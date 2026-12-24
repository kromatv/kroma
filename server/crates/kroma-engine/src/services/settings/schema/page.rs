//! Writes the rows of a settings view. A row's key names its messages, its
//! label and the hint under it when there is one, and what the store holds.

use serde_json::Value;

use super::{SettingGroup, SettingRow};
use crate::i18n;
use crate::services::settings::store::Settings;

/// A stored value, and the message a reader sees in its place.
pub(in crate::services::settings) type Choice = (&'static str, &'static str);

/// One reader's settings page.
pub(in crate::services::settings) struct Page<'a> {
    pub settings: &'a Settings,
    pub locale: &'a str,
}

impl Page<'_> {
    pub fn t(&self, key: &str) -> String {
        i18n::t(self.locale, key, &[])
    }

    fn t_if_written(&self, key: &str) -> Option<String> {
        i18n::is_message_key(key).then(|| self.t(key))
    }

    pub fn group(&self, title: &str, rows: Vec<SettingRow>) -> SettingGroup {
        SettingGroup {
            title: self.t(&format!("admin.{title}")),
            desc: self.t_if_written(&format!("admin.{title}Desc")),
            rows,
        }
    }

    /// The row of `key`, in the messages that `words` names.
    pub fn row(&self, key: &str, words: &str, kind: &'static str) -> SettingRow {
        SettingRow {
            key: key.to_owned(),
            label: self.t(&format!("admin.{words}")),
            desc: self.t_if_written(&format!("admin.{words}Hint")),
            kind,
            options: Vec::new(),
            option_labels: None,
            value: self.settings.get(key),
            applied: true,
            configured: None,
            names: None,
        }
    }

    pub fn toggle(&self, key: &str) -> SettingRow {
        self.row(key, key, "toggle")
    }

    pub fn text(&self, key: &str) -> SettingRow {
        self.row(key, key, "text")
    }

    /// A row that is read and never changed.
    pub fn shown(&self, key: &str, value: impl Into<Value>) -> SettingRow {
        SettingRow {
            value: value.into(),
            ..self.row(key, key, "value")
        }
    }

    /// A credential, of which the console learns only whether one is stored.
    pub fn password(&self, key: &str) -> SettingRow {
        SettingRow {
            value: Value::Null,
            configured: Some(!self.settings.get_str(key, "").is_empty()),
            ..self.row(key, key, "password")
        }
    }

    /// A button that runs what the client maps `key` to.
    pub fn action(&self, key: &str) -> SettingRow {
        SettingRow {
            value: Value::Null,
            ..self.row(key, key, "action")
        }
    }

    pub fn select<T: ToString>(
        &self,
        key: &str,
        options: impl IntoIterator<Item = T>,
    ) -> SettingRow {
        SettingRow {
            options: options
                .into_iter()
                .map(|option| option.to_string())
                .collect(),
            ..self.row(key, key, "select")
        }
    }

    pub fn choice(&self, key: &str, choices: &[Choice]) -> SettingRow {
        SettingRow {
            option_labels: Some(choices.iter().map(|(_, message)| self.t(message)).collect()),
            ..self.select(key, choices.iter().map(|(value, _)| value))
        }
    }

    pub fn percentage(&self, key: &str, options: &[&str]) -> SettingRow {
        let percent =
            |value: &&str| i18n::t(self.locale, "admin.optionPercent", &[("value", value)]);
        SettingRow {
            option_labels: Some(options.iter().map(percent).collect()),
            ..self.select(key, options)
        }
    }
}

impl SettingRow {
    /// The select with `label` in place of `option`, and every other option as
    /// it is stored.
    pub(super) fn naming(self, option: &str, label: String) -> Self {
        let mut labels = self.options.clone();
        for shown in labels.iter_mut().filter(|shown| *shown == option) {
            shown.clone_from(&label);
        }
        Self {
            option_labels: Some(labels),
            ..self
        }
    }
}

#[cfg(test)]
mod tests;
