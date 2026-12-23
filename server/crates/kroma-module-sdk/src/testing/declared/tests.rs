use serde_json::json;

use super::*;

fn declared() -> Declared {
    let manifest = json!({
        "id": "tv.acme.tonight",
        "name": "Tonight",
        "version": "0.1.0",
        "config": [
            { "key": "minutes", "label": "Minutes", "type": "number", "default": "110", "max": 240 },
            { "key": "webhook", "label": "Webhook", "type": "string" }
        ],
        "storage": { "core": { "read": ["items.id", "items.title", "users"], "write": ["items.rating"] } }
    });
    Declared::of(serde_json::from_value(manifest).expect("a valid manifest"))
}

fn saved(value: Value) -> Map<String, Value> {
    value.as_object().expect("an object").clone()
}

#[test]
fn a_setting_starts_at_the_default_the_manifest_gives_it() {
    assert_eq!(
        Value::Object(declared().defaults()),
        json!({ "minutes": 110 })
    );
}

#[test]
fn a_value_an_admin_could_save_is_admitted() {
    let values = saved(json!({ "minutes": 90, "webhook": "http://house.test" }));

    assert_eq!(declared().admits(&values), Ok(()));
}

#[test]
fn a_setting_the_manifest_does_not_declare_is_refused_by_name() {
    let refusal = declared()
        .admits(&saved(json!({ "minute": 90 })))
        .unwrap_err();

    assert!(
        refusal.contains("tv.acme.tonight has no setting `minute`"),
        "{refusal}"
    );
}

#[test]
fn a_value_past_the_bounds_of_its_setting_is_refused() {
    let refusal = declared()
        .admits(&saved(json!({ "minutes": 500 })))
        .unwrap_err();

    assert!(refusal.contains("`minutes` cannot hold 500"), "{refusal}");
}

#[test]
fn a_core_table_has_every_column_the_manifest_names() {
    let columns = declared().columns("items", &["title"]).unwrap();

    assert_eq!(columns, ["id", "rating", "title"]);
}

#[test]
fn a_column_the_manifest_does_not_name_is_refused() {
    let refusal = declared().columns("items", &["kind"]).unwrap_err();

    assert!(refusal.contains("may not read `items.kind`"), "{refusal}");
}

#[test]
fn a_whole_table_takes_the_columns_a_test_asks_for() {
    assert_eq!(
        declared().columns("users", &["name", "id"]).unwrap(),
        ["id", "name"]
    );
}

#[test]
fn a_module_that_declares_nothing_reads_nothing() {
    let manifest = json!({ "id": "tv.acme.bare", "name": "Bare", "version": "0.1.0" });
    let bare = Declared::of(serde_json::from_value(manifest).expect("a valid manifest"));

    assert!(bare.defaults().is_empty());
    assert!(bare.columns("items", &["id"]).is_err());
}
