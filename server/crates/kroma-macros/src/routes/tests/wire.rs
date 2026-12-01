use super::*;

const NAMED: &str = r#"impl::kroma::WireforS{fnschema(types:&mut::kroma::Types)->::kroma::serde_json::Value{types.named("S",::core::any::type_name::<Self>(),"#;

const NEWTYPE: &str = "impl::kroma::WireforS{constOPTIONAL:bool=<u32as::kroma::Wire>::OPTIONAL;fnschema(types:&mut::kroma::Types)->::kroma::serde_json::Value{<u32as::kroma::Wire>::schema(types)}}";

#[test]
fn a_struct_describes_each_field_by_its_wire_name() {
    let item = r#"#[serde(rename_all = "camelCase")] struct S { item_id: u32, #[serde(rename = "X")] r#type: u32, r#loop: Option<u8> }"#;

    let out = wire(item);

    assert_eq!(
        out,
        format!(
            "{NAMED}{}{}{}",
            r#"|types|::kroma::__private::object(::std::vec![::kroma::__private::field::<u32>(types,"itemId"),"#,
            r#"::kroma::__private::field::<u32>(types,"X"),::kroma::__private::field::<Option<u8>>(types,"loop")]))}}"#,
            ""
        )
    );
}

#[test]
fn a_struct_without_fields_describes_an_empty_object() {
    let items = [
        "struct S {}",
        "struct S { #[serde(skip)] a: u32, #[serde(skip_serializing)] b: u32 }",
    ];

    for item in items {
        let out = wire(item);

        assert_eq!(
            out,
            format!("{NAMED}|_|::kroma::__private::object(::std::vec::Vec::new()))}}}}"),
            "{item}"
        );
    }
}

#[test]
fn a_newtype_is_described_as_its_inner_type() {
    let items = [
        "struct S(u32);",
        "#[serde(transparent)] struct S { a: u32 }",
    ];

    for item in items {
        let out = wire(item);

        assert_eq!(out, NEWTYPE, "{item}");
    }
}

#[test]
fn a_transparent_struct_of_two_fields_is_an_object() {
    let out = wire("#[serde(transparent)] struct S { a: u32, b: u32 }");

    assert!(out.starts_with(NAMED), "{out}");
    assert!(out.contains(r#"field::<u32>(types,"b")"#), "{out}");
}

#[test]
fn a_field_serde_may_skip_is_not_required() {
    let item = r#"#[serde(rename_all = "snake_case")] struct S { #[serde(skip_serializing_if = "x", rename = "Y")] a_b: u32 }"#;

    let out = wire(item);

    assert!(
        out.contains(r#"::kroma::__private::skippable::<u32>(types,"Y")"#),
        "{out}"
    );
}

#[test]
fn serde_settings_that_do_not_change_a_name_are_passed_over() {
    let items = [
        r#"#[serde(rename_all(serialize = "camelCase"))] struct S { item_id: u32 }"#,
        r#"struct S { #[serde(rename(serialize = "x"))] item_id: u32 }"#,
        r#"#[serde(default, deny_unknown_fields, bound(serialize = "T: X"), crate = "x")] struct S { #[serde(default = "d", with = "m")] item_id: u32 }"#,
        "struct S { #[serde::x(skip)] #[doc = \"x\"] item_id: u32 }",
    ];

    for item in items {
        let out = wire(item);

        assert!(
            out.contains(r#"field::<u32>(types,"item_id")"#),
            "{item}: {out}"
        );
    }
}

#[test]
fn an_enum_lists_its_variants_by_their_wire_names() {
    let item = r#"#[serde(rename_all = "kebab-case")] enum E { InProgress, #[serde(rename = "ok")] Fine, #[serde(skip)] Gone }"#;

    let out = wire(item);

    assert!(
        out.ends_with(r#"|_|::kroma::__private::one_of(&["in-progress","ok"]))}}"#),
        "{out}"
    );
}

#[test]
fn an_enum_without_a_rule_keeps_its_rust_names() {
    let out = wire("enum E { InProgress }");

    assert!(out.contains(r#"one_of(&["InProgress"])"#), "{out}");
}

#[test]
fn a_dto_struct_derives_what_it_lacks_and_defaults() {
    let out = dto(
        "",
        "#[derive(Debug, Default, serde::Serialize)] struct S { a: u32 }",
    );

    assert_eq!(
        out,
        concat!(
            "#[derive(::kroma::serde::Deserialize,::kroma::Wire)]",
            "#[serde(crate=\"::kroma::serde\",rename_all=\"camelCase\",default)]",
            "#[derive(Debug,Default,serde::Serialize)]structS{a:u32}",
        )
    );
}

#[test]
fn a_dto_enum_has_no_default() {
    let out = dto("", "enum E { A, B }");

    assert_eq!(
        out,
        concat!(
            "#[derive(::kroma::serde::Serialize,::kroma::serde::Deserialize,::kroma::Wire)]",
            "#[serde(crate=\"::kroma::serde\",rename_all=\"camelCase\")]enumE{A,B}",
        )
    );
}
