//! Per-module admin state: the enabled flag each module carries, persisted in
//! the `moduleStates` settings blob (`{ id: { enabled } }`), and the values of
//! the settings it declares. The registry of which modules exist lives in
//! `kroma-module-kernel`.

use serde_json::{json, Map, Value};

use crate::db::Pool;
use crate::services::settings::Settings;

mod config;
mod places;
mod words;

pub use config::{forget_config, ConfigRefusal, ModuleConfig};
pub use places::{
    arrange_places, arrangement, arrangements, placings, set_arrangements, Arrangement,
    Arrangements, Placing, PLACES_KEY,
};
pub use words::ModuleWords;

fn states(settings: &Settings) -> Map<String, Value> {
    settings
        .get("moduleStates")
        .as_object()
        .cloned()
        .unwrap_or_default()
}

/// True when the module was never toggled.
pub fn module_enabled(settings: &Settings, id: &str) -> bool {
    states(settings)
        .get(id)
        .and_then(|s| s.get("enabled"))
        .and_then(Value::as_bool)
        .unwrap_or(true)
}

pub fn set_module_enabled(settings: &Settings, pool: &Pool, id: &str, enabled: bool) {
    settings.update_json(pool, "moduleStates", |current| {
        let mut all = current.as_object().cloned().unwrap_or_default();
        let mut entry = all
            .get(id)
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        entry.insert("enabled".into(), json!(enabled));
        all.insert(id.to_string(), Value::Object(entry));
        Value::Object(all)
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::testing::TempPool;

    fn store() -> (TempPool, Settings) {
        let pool = crate::db::testing::temp_pool("modstate");
        let settings = Settings::load(&pool);
        (pool, settings)
    }

    #[test]
    fn a_module_nobody_ever_toggled_is_enabled() {
        let (_pool, settings) = store();
        assert!(module_enabled(&settings, "tv.kroma.indexer"));
        assert!(module_enabled(&settings, "a.module.that.does.not.exist"));
    }

    #[test]
    fn the_enabled_flag_round_trips() {
        let (pool, settings) = store();
        set_module_enabled(&settings, &pool, "tv.kroma.vpn", false);
        assert!(!module_enabled(&settings, "tv.kroma.vpn"));
        assert!(module_enabled(&settings, "tv.kroma.indexer"));

        set_module_enabled(&settings, &pool, "tv.kroma.vpn", true);
        assert!(module_enabled(&settings, "tv.kroma.vpn"));
    }

    #[test]
    fn a_blob_written_by_hand_is_read_defensively() {
        let (pool, settings) = store();
        settings.update_json(&pool, "moduleStates", |_| json!("not an object"));
        assert!(module_enabled(&settings, "tv.kroma.indexer"));

        settings.update_json(
            &pool,
            "moduleStates",
            |_| json!({ "tv.kroma.indexer": { "enabled": "yes" } }),
        );
        assert!(module_enabled(&settings, "tv.kroma.indexer"));

        set_module_enabled(&settings, &pool, "tv.kroma.indexer", false);
        assert!(!module_enabled(&settings, "tv.kroma.indexer"));
    }

    #[test]
    fn state_survives_a_reload_from_the_database() {
        let (pool, settings) = store();
        set_module_enabled(&settings, &pool, "tv.kroma.vector", false);

        let reloaded = Settings::load(&pool);
        assert!(!module_enabled(&reloaded, "tv.kroma.vector"));
    }
}
