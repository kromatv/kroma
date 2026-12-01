use super::*;

type Schema = fn(&mut Types) -> Value;

fn described(schemas: &[Schema]) -> Vec<Value> {
    let mut types = Types::default();
    schemas.iter().map(|schema| schema(&mut types)).collect()
}

#[test]
fn a_named_type_is_described_once_and_referred_to() {
    let mut types = Types::default();

    let first = types.named("Note", "a::Note", |_| json!({ "type": "object" }));
    let second = types.named("Note", "a::Note", |_| json!({ "type": "never" }));

    assert_eq!(first, json!({ "$ref": "#/types/Note" }));
    assert_eq!(second, first);
    assert_eq!(types.into_map()["Note"], json!({ "type": "object" }));
}

#[test]
fn a_second_type_with_the_same_name_is_kept_under_its_full_path() {
    let mut types = Types::default();
    types.named("Status", "a::Status", |_| json!({ "enum": ["on"] }));

    let other = types.named("Status", "b::Status", |_| json!({ "enum": ["off"] }));

    assert_eq!(other, json!({ "$ref": "#/types/b__Status" }));
    assert_eq!(types.into_map().len(), 2);
}

#[test]
fn an_optional_field_is_not_required() {
    let mut types = Types::default();

    let described = object(vec![
        field::<String>(&mut types, "body"),
        field::<Option<String>>(&mut types, "note"),
    ]);

    assert_eq!(described["required"], json!(["body"]));
}

#[test]
fn a_field_serde_may_skip_is_not_required() {
    let mut types = Types::default();

    let described = object(vec![skippable::<String>(&mut types, "body")]);

    assert_eq!(
        described,
        json!({ "type": "object", "properties": { "body": { "type": "string" } }, "required": [] })
    );
}

#[test]
fn each_scalar_is_described_by_its_json_type() {
    let cases: [(Schema, &str); 20] = [
        (String::schema, "string"),
        (str::schema, "string"),
        (char::schema, "string"),
        (IpAddr::schema, "string"),
        (Ipv4Addr::schema, "string"),
        (Ipv6Addr::schema, "string"),
        (Cow::<str>::schema, "string"),
        (bool::schema, "boolean"),
        (i8::schema, "integer"),
        (i16::schema, "integer"),
        (i32::schema, "integer"),
        (i64::schema, "integer"),
        (isize::schema, "integer"),
        (u8::schema, "integer"),
        (u16::schema, "integer"),
        (u32::schema, "integer"),
        (u64::schema, "integer"),
        (usize::schema, "integer"),
        (f32::schema, "number"),
        (f64::schema, "number"),
    ];

    let kinds = described(&cases.map(|(schema, _)| schema));

    assert_eq!(kinds, cases.map(|(_, kind)| json!({ "type": kind })));
}

#[test]
fn each_sequence_is_an_array_of_its_items() {
    let sequences: [Schema; 5] = [
        Vec::<u8>::schema,
        VecDeque::<u8>::schema,
        BTreeSet::<u8>::schema,
        HashSet::<u8>::schema,
        <[u8]>::schema,
    ];

    let kinds = described(&sequences);

    assert!(
        kinds
            .iter()
            .all(|kind| *kind == json!({ "type": "array", "items": { "type": "integer" } })),
        "{kinds:?}"
    );
}

#[test]
fn each_map_is_an_object_of_its_values() {
    let maps: [Schema; 2] = [
        HashMap::<String, bool>::schema,
        BTreeMap::<String, bool>::schema,
    ];

    let kinds = described(&maps);

    assert!(
        kinds.iter().all(|kind| *kind
            == json!({ "type": "object", "additionalProperties": { "type": "boolean" } })),
        "{kinds:?}"
    );
}

#[test]
fn a_pointer_is_described_as_what_it_points_to() {
    let pointers: [Schema; 3] = [Box::<u8>::schema, Arc::<u8>::schema, <&u8>::schema];

    let kinds = described(&pointers);

    assert!(
        kinds
            .iter()
            .all(|kind| *kind == json!({ "type": "integer" })),
        "{kinds:?}"
    );
}

#[test]
fn a_pointer_to_an_option_may_be_left_out() {
    let optional = [
        Box::<Option<u8>>::OPTIONAL,
        Arc::<Option<u8>>::OPTIONAL,
        <&Option<u8>>::OPTIONAL,
        Box::<u8>::OPTIONAL,
    ];

    assert_eq!(optional, [true, true, true, false]);
}

#[test]
fn an_option_may_be_null() {
    let kinds = described(&[Option::<u8>::schema]);

    assert_eq!(
        kinds,
        [json!({ "anyOf": [{ "type": "integer" }, { "type": "null" }] })]
    );
}

#[test]
fn any_json_value_is_described_by_the_empty_schema() {
    let kinds = described(&[Value::schema]);

    assert_eq!(kinds, [json!({})]);
}

#[test]
fn a_unit_enum_lists_its_wire_names() {
    let described = one_of(&["on", "off"]);

    assert_eq!(described, json!({ "enum": ["on", "off"] }));
}
