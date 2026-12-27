use serde_json::json;

use super::*;

#[test]
fn a_field_reads_null_and_missing_as_its_default() {
    let types = json!({ "Job": { "fields": { "id": "string", "note": "string?" } } });

    let out = compact(&expand(
        one_method(json!({ "ask": "Job", "answer": "unit" })),
        types,
    ));

    assert!(
        out.contains(r#"#[serde(crate="::kroma::serde",default)]pubstructJob"#),
        "{out}"
    );
    assert!(out.contains(r#"#[serde(deserialize_with="::kroma::point::wire::or_default")]pubid:::std::string::String"#), "{out}");
    assert!(
        out.contains("pubnote:::core::option::Option<::std::string::String>"),
        "{out}"
    );
}

#[test]
fn a_camel_case_key_becomes_a_snake_case_field_renamed_to_its_wire_name() {
    let types = json!({ "Job": { "fields": { "exitIp": "string?" } } });

    let out = compact(&expand(one_method(json!({ "answer": "Job" })), types));

    assert!(
        out.contains(r#"#[serde(rename="exitIp")]pubexit_ip:"#),
        "{out}"
    );
}

#[test]
fn a_field_spec_carries_its_aliases_and_what_it_omits() {
    let field = json!({ "type": "u64", "aliases": ["downloaded_bytes"], "doc": "Progress." });
    let hash = json!({ "type": "string?", "omit": "none" });
    let types = json!({ "Job": { "fields": { "done": field, "hash": hash, "tags": { "type": "[string]", "omit": "empty" } } } });

    let out = compact(&expand(one_method(json!({ "answer": "Job" })), types));

    assert!(out.contains(r#"#[doc="Progress."]"#), "{out}");
    assert!(out.contains(r#"alias="downloaded_bytes""#), "{out}");
    assert!(
        out.contains(r#"skip_serializing_if="::core::option::Option::is_none""#),
        "{out}"
    );
    assert!(
        out.contains(r#"skip_serializing_if="::kroma::point::wire::is_empty""#),
        "{out}"
    );
}

#[test]
fn a_secret_field_is_redacted_from_debug() {
    let types = json!({ "Login": { "fields": { "user": "string", "password": { "type": "string", "secret": true } } } });

    let out = compact(&expand(one_method(json!({ "answer": "Login" })), types));

    assert!(
        !out.contains("#[derive(::core::fmt::Debug,::core::clone::Clone,::core::default::Default"),
        "{out}"
    );
    assert!(out.contains(r#".field("password",&"[redacted]")"#), "{out}");
}

#[test]
fn an_unknown_enum_value_reads_as_other_which_is_also_the_default() {
    let types = json!({ "State": { "enum": ["queued", "notLocked", "error"], "other": "error" } });

    let out = compact(&expand(one_method(json!({ "answer": "State" })), types));

    assert!(
        out.contains(r#"#[serde(rename="notLocked")]NotLocked"#),
        "{out}"
    );
    assert!(
        out.contains(r#"#[default]#[serde(rename="error",other)]Error"#),
        "{out}"
    );
}

#[test]
fn a_tagged_union_names_its_tag_and_reads_an_unknown_tag_as_other() {
    let union =
        json!({ "keep": "unit", "block": { "fields": { "reason": "string?" } }, "move": "Job" });
    let types = json!({ "Job": { "fields": { "id": "string" } }, "Verdict": { "union": union, "tag": "verdict", "other": "keep" } });

    let out = compact(&expand(one_method(json!({ "answer": "Verdict" })), types));

    assert!(
        out.contains(r#"#[serde(crate="::kroma::serde",tag="verdict")]"#),
        "{out}"
    );
    assert!(
        out.contains(r#"#[default]#[serde(rename="keep",other)]Keep"#),
        "{out}"
    );
    assert!(
        out.contains(r#"Block{#[serde(default)]reason:::core::option::Option"#),
        "{out}"
    );
    assert!(out.contains(r#"#[serde(rename="move")]Move(Job)"#), "{out}");
}

#[test]
fn an_externally_tagged_union_defaults_to_its_first_variant() {
    let points = one_method(json!({ "answer": "Target" }));
    let types = r#"{
        "Target": { "union": { "url": "string", "bytes": "[u8]" } },
        "Place": { "union": { "on-disk": { "fields": { "path": "string" } }, "url": "string" } }
    }"#;
    let file = format!(r#"{{ "definer": "{DEFINER}", "points": {points}, "types": {types} }}"#);

    let out = compact(&expansion(&file, DEFINER));

    assert!(out.contains("impl::core::default::DefaultforTarget{fndefault()->Self{Self::Url(::core::default::Default::default())}}"), "{out}");
    assert!(out.contains("impl::core::default::DefaultforPlace{fndefault()->Self{Self::OnDisk{path:::core::default::Default::default(),}}}"), "{out}");
}

#[test]
fn a_module_point_is_named_after_its_definer_and_a_core_point_is_bare() {
    let points = one_method(json!({ "answer": "unit" }));
    let core = json!({ "definer": "core", "points": points.clone() }).to_string();

    let module = compact(&expand(points, json!({})));
    let bare = compact(&expansion(&core, "core"));

    assert!(
        module.contains(r#"pubmodjob{pubconstPOINT:&str="test.kroma.sample/job";"#),
        "{module}"
    );
    assert!(bare.contains(r#"pubconstPOINT:&str="job";"#), "{bare}");
}

#[test]
fn an_optional_method_answers_unserved_until_a_provider_writes_it() {
    let method = json!({ "ask": "Job", "answer": "unit", "optional": true });

    let out = compact(&expand(one_method(method), job_types()));

    assert!(
        out.contains("fnrun(&self,_ctx:::kroma::Ctx,_ask:super::Job)"),
        "{out}"
    );
    assert!(
        out.contains("async{::core::result::Result::Err(::kroma::point::unserved())}"),
        "{out}"
    );
    assert!(out.contains("constOPTIONAL:bool=true;"), "{out}");
}

#[test]
fn a_method_with_no_ask_takes_no_argument_on_either_side() {
    let out = compact(&expand(
        one_method(json!({ "answer": "bool", "envelope": "bare" })),
        json!({}),
    ));

    assert!(out.contains("typeAsk=::kroma::point::Empty;"), "{out}");
    assert!(
        out.contains("typeEnvelope=::kroma::point::BareEnvelope;"),
        "{out}"
    );
    assert!(out.contains("fnrun(&self,ctx:::kroma::Ctx)->"), "{out}");
    assert!(
        out.contains("pubfnrun(&self)->::core::result::Result<bool,::kroma::point::Unanswered>"),
        "{out}"
    );
}

#[test]
fn the_peer_is_built_the_way_its_point_answers() {
    let named = json!({ "client": { "version": 2, "revision": 3, "answers": "named", "methods": { "test": { "answer": "string" } } } });

    let one = compact(&expand(one_method(json!({ "answer": "unit" })), json!({})));
    let out = compact(&expand(named, json!({})));

    assert!(
        one.contains("pubfnone(") && !one.contains("pubfnall("),
        "{one}"
    );
    assert!(
        out.contains("pubfnnamed(") && out.contains("pubfnall(") && out.contains("pubfnmodule("),
        "{out}"
    );
    assert!(
        out.contains("constVERSION:u32=2;constREVISION:u32=3;"),
        "{out}"
    );
}

#[test]
fn limits_and_examples_become_the_method_constants() {
    let method = json!({
        "ask": "Job", "answer": "bytes", "envelope": "bytes",
        "limits": { "askBytes": 16_777_216, "seconds": 600 },
        "examples": [{ "ask": { "id": "a" } }]
    });

    let out = compact(&expand(one_method(method), job_types()));

    assert!(
        out.contains("constASK_BYTES:usize=16777216;constSECONDS:u32=600;"),
        "{out}"
    );
    assert!(
        out.contains(r#"ask:::core::option::Option::Some("{\"id\":\"a\"}")"#),
        "{out}"
    );
    assert!(out.contains("typeAnswer=::std::vec::Vec<u8>;"), "{out}");
}

#[test]
fn a_method_name_becomes_a_snake_case_function_and_a_pascal_case_marker() {
    let points = json!({ "grab": { "version": 1, "revision": 1, "answers": "one", "methods": { "list-files": { "answer": "[string]" } } } });

    let out = compact(&expand(points, json!({})));

    assert!(out.contains("pubstructListFiles;"), "{out}");
    assert!(out.contains("pubfnlist_files(&self)"), "{out}");
    assert!(
        out.contains(r#"constNAME:&'staticstr="list-files";"#),
        "{out}"
    );
}

#[test]
fn a_file_naming_another_definer_is_refused() {
    let file = json!({ "definer": "tv.kroma.other", "points": {} }).to_string();

    let out = expansion(&file, DEFINER);

    assert!(out.contains("defines `tv.kroma.other`"), "{out}");
}

#[test]
fn a_wire_name_rust_cannot_spell_still_becomes_a_field_or_a_variant() {
    let types = json!({
        "J": { "fields": { "type": "string", "self": "string", "4k": "bool" } },
        "Q": { "enum": ["1080p", "other"], "other": "other" }
    });

    let out = compact(&expand(one_method(json!({ "answer": "J" })), types));

    assert!(out.contains("pubr#type:"), "{out}");
    assert!(out.contains(r#"#[serde(rename="self",deserialize_with="::kroma::point::wire::or_default")]pubself_:"#), "{out}");
    assert!(
        out.contains(
            r#"#[serde(rename="4k",deserialize_with="::kroma::point::wire::or_default")]pub_4k:"#
        ),
        "{out}"
    );
    assert!(out.contains(r#"#[serde(rename="1080p")]V1080p"#), "{out}");
}

#[test]
fn a_deprecated_field_says_so_in_its_doc() {
    let old = json!({ "type": "u64", "deprecated": "read `total` instead" });
    let types = json!({ "J": { "fields": { "old": old, "gone": { "type": "bool", "deprecated": true } } } });

    let out = expand(one_method(json!({ "answer": "J" })), types);

    assert!(
        out.contains(r#"#[doc = "Deprecated: read `total` instead"]"#),
        "{out}"
    );
    assert!(out.contains(r#"#[doc = "Deprecated."]"#), "{out}");
}

#[test]
fn a_file_that_opens_slots_expands_its_points_and_types() {
    let slot = json!({ "kind": "panel", "version": 1, "revision": 1, "props": "ClientSettingsProps", "doc": "A client's own settings." });
    let file = json!({
        "definer": DEFINER,
        "points": one_method(json!({ "answer": "unit" })),
        "slots": { "client.settings": slot },
        "types": { "ClientSettingsProps": { "fields": { "clientId": "string", "readOnly": "bool" } } },
    });

    let out = compact(&expansion(&file.to_string(), DEFINER));

    assert!(out.contains("pubmodjob"), "{out}");
    assert!(out.contains("pubstructClientSettingsProps"), "{out}");
}
