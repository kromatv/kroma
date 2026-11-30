//! What a module's declared settings hold, kept in the core settings under
//! `<module id>/<key>`.

use kroma_module_manifest::ConfigSetting;
use serde_json::{Map, Value};

use crate::db::Pool;
use crate::services::settings::Settings;

#[cfg(test)]
mod tests;

/// One module's declared settings, over the core settings store.
#[derive(Clone, Copy)]
pub struct ModuleConfig<'a> {
    pub id: &'a str,
    pub declared: &'a [ConfigSetting],
}

/// Why a save stored nothing.
#[derive(Debug)]
pub enum ConfigRefusal {
    Undeclared(String),
    Inadmissible(String),
    Unsaved(anyhow::Error),
}

fn storage_key(id: &str, key: &str) -> String {
    format!("{id}/{key}")
}

fn kept_secret(setting: &ConfigSetting, value: &Value) -> bool {
    setting.is_secret() && value.as_str() == Some("")
}

impl ModuleConfig<'_> {
    fn stored(&self, settings: &Settings, setting: &ConfigSetting) -> Option<Value> {
        Some(settings.get(&storage_key(self.id, setting.key()))).filter(|v| setting.admits(v))
    }

    /// Each declared setting's stored value, else its default; a setting with
    /// neither is left out. Secrets included.
    pub fn values(&self, settings: &Settings) -> Map<String, Value> {
        self.declared
            .iter()
            .filter_map(|setting| {
                let value = self
                    .stored(settings, setting)
                    .or_else(|| setting.default_value())?;
                Some((setting.key().to_string(), value))
            })
            .collect()
    }

    /// Whether a value is stored for `setting`, its default aside.
    pub fn is_set(&self, settings: &Settings, setting: &ConfigSetting) -> bool {
        self.stored(settings, setting).is_some()
    }

    /// Store `patch` once every key in it is declared and every value admitted; a
    /// refused patch stores nothing. An empty string for a secret keeps the secret.
    pub fn save(
        &self,
        settings: &Settings,
        pool: &Pool,
        patch: Map<String, Value>,
    ) -> Result<(), ConfigRefusal> {
        for (key, value) in self.accepted(patch)? {
            settings
                .set_internal(pool, &storage_key(self.id, &key), value)
                .map_err(ConfigRefusal::Unsaved)?;
        }
        Ok(())
    }

    fn accepted(&self, patch: Map<String, Value>) -> Result<Vec<(String, Value)>, ConfigRefusal> {
        let mut accepted = Vec::new();
        for (key, value) in patch {
            let Some(setting) = self.declared.iter().find(|s| s.key() == key) else {
                return Err(ConfigRefusal::Undeclared(key));
            };
            if !setting.admits(&value) {
                return Err(ConfigRefusal::Inadmissible(key));
            }
            if !kept_secret(setting, &value) {
                accepted.push((key, value));
            }
        }
        Ok(accepted)
    }
}

/// Remove every value module `id` holds, whether its manifest still declares it
/// or not.
pub fn forget_config(settings: &Settings, pool: &Pool, id: &str) -> anyhow::Result<()> {
    settings.remove_prefixed(pool, &storage_key(id, ""))
}
