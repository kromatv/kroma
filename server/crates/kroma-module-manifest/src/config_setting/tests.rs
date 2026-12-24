use serde_json::json;

use crate::{ConfigField, ModuleManifest};

fn declaring(config: &str) -> Result<ModuleManifest, String> {
    serde_json::from_str(&format!(
        r#"{{ "id": "com.example.notes", "name": "Notes", "version": "1.0.0", "config": {config} }}"#
    ))
    .map_err(|error| error.to_string())
}

fn refusal(config: &str) -> String {
    declaring(config).unwrap_err()
}

fn refusal_of(field: &serde_json::Value) -> String {
    let mut field = field.clone();
    field["label"] = json!("config.thing");
    refusal(&json!([field]).to_string())
}

fn with_key(mut shape: serde_json::Value) -> serde_json::Value {
    shape["key"] = json!("thing");
    shape
}

const LIMIT: &str = r#"[{ "key": "limit", "label": "config.limit", "type": "number",
    "default": "10", "min": 1, "max": 50, "help": "config.limitHelp" }]"#;

#[test]
fn a_setting_reads_as_its_field_with_bounds_and_help() {
    let manifest = declaring(LIMIT).unwrap();

    let limit = &manifest.config[0];
    assert_eq!(limit.key(), "limit");
    assert_eq!(limit.field.label, "config.limit");
    assert_eq!(limit.help.as_deref(), Some("config.limitHelp"));
    assert_eq!(limit.default_value(), Some(json!(10)));
}

#[test]
fn a_declaration_with_bounds_and_help_still_reads_as_plain_fields() {
    let plain: Vec<ConfigField> = serde_json::from_str(LIMIT).unwrap();

    assert_eq!(plain[0].key, "limit");
    assert_eq!(plain[0].default.as_deref(), Some("10"));
}

#[test]
fn a_setting_round_trips_through_its_wire_shape() {
    let manifest = declaring(LIMIT).unwrap();

    let back: ModuleManifest =
        serde_json::from_value(serde_json::to_value(&manifest).unwrap()).unwrap();

    assert_eq!(back.config, manifest.config);
}

#[test]
fn an_absent_or_null_config_declares_nothing() {
    let absent: ModuleManifest =
        serde_json::from_str(r#"{ "id": "a", "name": "A", "version": "1.0.0" }"#).unwrap();

    let null = declaring("null").unwrap();

    assert!(absent.config.is_empty());
    assert!(null.config.is_empty());
}

#[test]
fn each_default_stands_for_a_value_of_its_type() {
    let manifest = declaring(
        r#"[{ "key": "ratio", "label": "r", "type": "number", "default": "0.5" },
            { "key": "loud", "label": "l", "type": "bool", "default": "true" },
            { "key": "mode", "label": "m", "type": "select", "options": ["fast", "slow"], "default": "slow" },
            { "key": "greeting", "label": "g", "type": "string", "default": "hi" },
            { "key": "token", "label": "t", "type": "string", "secret": true }]"#,
    )
    .unwrap();

    let defaults: Vec<_> = manifest.config.iter().map(|s| s.default_value()).collect();

    assert_eq!(
        defaults,
        [
            Some(json!(0.5)),
            Some(json!(true)),
            Some(json!("slow")),
            Some(json!("hi")),
            None
        ]
    );
}

#[test]
fn a_setting_admits_only_values_of_its_type_within_its_bounds_and_options() {
    let manifest = declaring(
        r#"[{ "key": "limit", "label": "l", "type": "number", "min": 1, "max": 50 },
            { "key": "mode", "label": "m", "type": "select", "options": ["fast", "slow"] },
            { "key": "loud", "label": "o", "type": "bool" },
            { "key": "name", "label": "n", "type": "string" }]"#,
    )
    .unwrap();
    let [limit, mode, loud, name] = &manifest.config[..] else {
        panic!("four settings");
    };

    let admitted = [
        limit.admits(&json!(1)),
        limit.admits(&json!(50)),
        mode.admits(&json!("fast")),
        loud.admits(&json!(false)),
        name.admits(&json!("")),
    ];
    let refused = [
        limit.admits(&json!(0)),
        limit.admits(&json!(51)),
        limit.admits(&json!("10")),
        mode.admits(&json!("medium")),
        loud.admits(&json!("true")),
        name.admits(&json!(3)),
    ];

    assert_eq!(admitted, [true; 5]);
    assert_eq!(refused, [false; 6]);
}

#[test]
fn a_key_starts_with_a_lowercase_letter_then_letters_and_digits() {
    let keys = ["Limit", "max-size", "2fast", "", "with space"];

    let refusals = keys.map(|key| refusal_of(&json!({ "key": key, "type": "string" })));

    for (key, refused) in keys.iter().zip(refusals) {
        assert!(refused.contains("is not a setting key"), "{key}: {refused}");
    }
}

#[test]
fn a_key_is_declared_once() {
    let refused = refusal(
        r#"[{ "key": "limit", "label": "a", "type": "number" },
            { "key": "limit", "label": "b", "type": "string" }]"#,
    );

    assert!(
        refused.contains("config: limit is declared twice"),
        "{refused}"
    );
}

#[test]
fn a_type_this_build_does_not_draw_is_refused() {
    let refused = refusal(r#"[{ "key": "when", "label": "w", "type": "date" }]"#);

    assert!(
        refused.contains("is none of string, number, bool, select"),
        "{refused}"
    );
}

#[test]
fn a_number_may_be_held_to_a_single_value() {
    let only = json!([{ "key": "limit", "label": "l", "type": "number", "min": 5, "max": 5 }]);

    let manifest = declaring(&only.to_string()).unwrap();

    assert!(manifest.config[0].admits(&json!(5)));
}

#[test]
fn a_declaration_that_cannot_be_drawn_says_what_is_wrong_with_it() {
    let cases = [
        (json!({ "type": "select" }), "a select lists its options"),
        (
            json!({ "type": "string", "min": 1 }),
            "only a number has a min or a max",
        ),
        (
            json!({ "type": "number", "min": 5, "max": 1 }),
            "min is above max",
        ),
        (
            json!({ "type": "bool", "secret": true }),
            "only a string can be secret",
        ),
        (
            json!({ "type": "string", "secret": true, "default": "hunter2" }),
            "a secret has no default",
        ),
        (
            json!({ "type": "number", "default": "ten" }),
            "does not read as its type",
        ),
        (
            json!({ "type": "bool", "default": "yes" }),
            "does not read as its type",
        ),
        (
            json!({ "type": "number", "default": "99", "max": 50 }),
            "outside its bounds or its options",
        ),
        (
            json!({ "type": "select", "options": ["fast"], "default": "slow" }),
            "outside its bounds or its options",
        ),
    ];

    let refusals = cases.clone().map(|(shape, _)| refusal_of(&with_key(shape)));

    for ((shape, expected), refused) in cases.iter().zip(refusals) {
        assert!(refused.contains(expected), "{shape}: {refused}");
    }
}
