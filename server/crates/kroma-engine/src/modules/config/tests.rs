use serde_json::json;

use super::*;
use crate::db::testing::TempPool;

const NOTES: &str = "com.example.notes";

fn declared() -> Vec<ConfigSetting> {
    serde_json::from_value(json!([
        { "key": "limit", "label": "config.limit", "type": "number", "default": "10", "min": 1, "max": 50 },
        { "key": "mode", "label": "config.mode", "type": "select", "options": ["fast", "slow"] },
        { "key": "apiKey", "label": "config.apiKey", "type": "string", "secret": true },
    ]))
    .unwrap()
}

fn store() -> (TempPool, Settings) {
    let pool = crate::db::testing::temp_pool("module-config");
    let settings = Settings::load(&pool);
    (pool, settings)
}

fn patch(values: serde_json::Value) -> Map<String, Value> {
    values.as_object().cloned().unwrap()
}

#[test]
fn an_unset_setting_holds_its_default_and_one_without_a_default_is_left_out() {
    let (_pool, settings) = store();
    let declared = declared();

    let values = ModuleConfig {
        id: NOTES,
        declared: &declared,
    }
    .values(&settings);

    assert_eq!(Value::Object(values), json!({ "limit": 10 }));
}

#[test]
fn a_saved_value_is_kept_under_the_module_id_and_read_back() {
    let (pool, settings) = store();
    let declared = declared();
    let config = ModuleConfig {
        id: NOTES,
        declared: &declared,
    };

    config
        .save(
            &settings,
            &pool,
            patch(json!({ "limit": 25, "mode": "slow", "apiKey": "k-1" })),
        )
        .unwrap();

    assert_eq!(
        Value::Object(config.values(&Settings::load(&pool))),
        json!({ "limit": 25, "mode": "slow", "apiKey": "k-1" })
    );
    assert_eq!(settings.get("com.example.notes/limit"), json!(25));
}

#[test]
fn an_empty_secret_keeps_the_one_already_saved() {
    let (pool, settings) = store();
    let declared = declared();
    let config = ModuleConfig {
        id: NOTES,
        declared: &declared,
    };
    config
        .save(&settings, &pool, patch(json!({ "apiKey": "k-1" })))
        .unwrap();

    config
        .save(&settings, &pool, patch(json!({ "apiKey": "", "limit": 3 })))
        .unwrap();

    assert_eq!(config.values(&settings)["apiKey"], json!("k-1"));
    assert!(config.is_set(&settings, &declared[2]));
    assert!(!config.is_set(&settings, &declared[1]));
}

#[test]
fn a_patch_with_an_undeclared_key_or_a_refused_value_stores_nothing() {
    let (pool, settings) = store();
    let declared = declared();
    let config = ModuleConfig {
        id: NOTES,
        declared: &declared,
    };

    let undeclared = config.save(
        &settings,
        &pool,
        patch(json!({ "limit": 5, "colour": "red" })),
    );
    let out_of_bounds = config.save(
        &settings,
        &pool,
        patch(json!({ "mode": "fast", "limit": 99 })),
    );

    assert!(matches!(undeclared, Err(ConfigRefusal::Undeclared(key)) if key == "colour"));
    assert!(matches!(out_of_bounds, Err(ConfigRefusal::Inadmissible(key)) if key == "limit"));
    assert_eq!(
        Value::Object(config.values(&settings)),
        json!({ "limit": 10 })
    );
}

#[test]
fn a_stored_value_the_setting_no_longer_admits_reads_as_its_default() {
    let (pool, settings) = store();
    let declared = declared();
    settings
        .set_internal(&pool, "com.example.notes/limit", json!("ten"))
        .unwrap();

    let values = ModuleConfig {
        id: NOTES,
        declared: &declared,
    }
    .values(&settings);

    assert_eq!(values["limit"], json!(10));
}

#[test]
fn forgetting_a_module_removes_every_value_it_holds_and_no_other_modules() {
    let (pool, settings) = store();
    let declared = declared();
    let notes = ModuleConfig {
        id: NOTES,
        declared: &declared,
    };
    let other = ModuleConfig {
        id: "com.example.other",
        declared: &declared,
    };
    notes
        .save(
            &settings,
            &pool,
            patch(json!({ "limit": 30, "apiKey": "k" })),
        )
        .unwrap();
    other
        .save(&settings, &pool, patch(json!({ "limit": 40 })))
        .unwrap();

    forget_config(&settings, &pool, NOTES).unwrap();

    assert_eq!(
        Value::Object(notes.values(&settings)),
        json!({ "limit": 10 })
    );
    assert_eq!(other.values(&Settings::load(&pool))["limit"], json!(40));
}
