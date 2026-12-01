use kroma::Wire;
use serde_json::json;

use super::*;

#[test]
fn a_scope_is_described_as_one_object_per_kind() {
    let mut types = Types::default();

    SearchScope::schema(&mut types);

    let described = &types.into_map()["SearchScope"];
    let kinds: Vec<&Value> = described["anyOf"]
        .as_array()
        .unwrap()
        .iter()
        .map(|one| &one["properties"]["kind"]["enum"][0])
        .collect();
    assert_eq!(kinds, [&json!("all"), &json!("movie"), &json!("season"), &json!("episode")]);
    assert_eq!(described["anyOf"][3]["required"], json!(["kind", "season", "episode"]));
}

#[test]
fn a_kind_is_described_and_sent_as_its_word() {
    let mut types = Types::default();

    let described = Kind::schema(&mut types);

    assert_eq!(described, json!({ "enum": ["movie", "show"] }));
    assert_eq!(serde_json::to_value(Kind(RequestKind::Show)).unwrap(), "show");
}

#[test]
fn an_opaque_value_crosses_as_the_value_inside_it() {
    let mut types = Types::default();

    let described = Opaque::<Vec<u32>>::schema(&mut types);

    assert_eq!(described, Value::schema(&mut types));
    assert_eq!(serde_json::to_value(Opaque(vec![1, 2])).unwrap(), json!([1, 2]));
}
