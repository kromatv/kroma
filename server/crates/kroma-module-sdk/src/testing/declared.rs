use std::collections::BTreeSet;
use std::path::Path;

use kroma_module_manifest::{ConfigSetting, ModuleManifest};
use serde_json::{Map, Value};

pub(super) fn manifest_beside_this_crate() -> Option<ModuleManifest> {
    let crate_dir = std::env::var_os("CARGO_MANIFEST_DIR")?;
    let json = std::fs::read_to_string(Path::new(&crate_dir).parent()?.join("module.json")).ok()?;
    serde_json::from_str(&json).ok()
}

/// What a module's `module.json` lets its code see of a server, held against
/// what a test puts there: its own settings, and its slice of the core database.
#[derive(Clone)]
pub struct Declared {
    module: String,
    settings: Vec<ConfigSetting>,
    core: Vec<String>,
}

impl Declared {
    pub fn of(manifest: ModuleManifest) -> Self {
        let core = manifest.storage.unwrap_or_default().core;
        Self {
            module: manifest.id,
            settings: manifest.config,
            core: core.read.into_iter().chain(core.write).collect(),
        }
    }

    /// The `module.json` in the parent of `CARGO_MANIFEST_DIR`, where
    /// `embedded_module!` finds it. `None` for a crate that is not a module's.
    pub fn beside_this_crate() -> Option<Self> {
        manifest_beside_this_crate().map(Self::of)
    }

    /// Each declared setting that has a default, by key.
    pub fn defaults(&self) -> Map<String, Value> {
        self.settings
            .iter()
            .filter_map(|setting| Some((setting.key().to_string(), setting.default_value()?)))
            .collect()
    }

    /// `saved` as an admin saves it, refused with the module and the setting
    /// named when `module.json` does not declare it or its value cannot be saved.
    pub fn admits(&self, saved: &Map<String, Value>) -> Result<(), String> {
        for (key, value) in saved {
            let Some(setting) = self.settings.iter().find(|setting| setting.key() == key) else {
                return Err(format!(
                    "{} has no setting `{key}`: its module.json does not declare it under config",
                    self.module
                ));
            };
            if !setting.admits(value) {
                return Err(format!(
                    "{}: the setting `{key}` cannot hold {value}, by what its module.json declares",
                    self.module
                ));
            }
        }
        Ok(())
    }

    /// The columns of the core's `table` the module may reach: the ones its
    /// `storage.core` names, and `asked` where it names the whole table. Refused,
    /// with the column named, when a server would refuse the same read.
    pub fn columns(&self, table: &str, asked: &[&str]) -> Result<Vec<String>, String> {
        let named = self.columns_named(table);
        let is_whole = self.core.iter().any(|entry| entry == table);
        let stray = asked.iter().find(|column| !named.contains(**column));
        match stray {
            Some(column) if !is_whole => Err(format!(
                "{} may not read `{table}.{column}`: its module.json does not name it under \
                 storage.core",
                self.module
            )),
            _ => {
                let all: BTreeSet<&str> = named.into_iter().chain(asked.iter().copied()).collect();
                Ok(all.into_iter().map(str::to_string).collect())
            }
        }
    }

    fn columns_named(&self, table: &str) -> BTreeSet<&str> {
        self.core
            .iter()
            .filter_map(|entry| entry.strip_prefix(table)?.strip_prefix('.'))
            .collect()
    }
}

#[cfg(test)]
mod tests;
