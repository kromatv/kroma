use serde_json::{Value, json};

use super::*;

fn refused(method: Value, types: Value) -> String {
    expand(one_method(method), types)
}

fn names(out: &str, problem: &str) -> bool {
    out.starts_with("compile_error!") && out.contains(problem)
}

#[test]
fn an_unknown_key_is_named_with_where_it_is() {
    let out = refused(json!({ "answer": "unit", "optinal": true }), json!({}));

    assert!(
        names(&out, "point `job`, method `run`: unknown key `optinal`"),
        "{out}"
    );
}

#[test]
fn a_type_the_file_does_not_declare_is_refused() {
    let out = refused(json!({ "answer": "Missing" }), json!({}));

    assert!(names(&out, "no type `Missing` in the file"), "{out}");
}

#[test]
fn a_recursive_type_is_refused() {
    let types = json!({ "Node": { "fields": { "next": "Node?" } } });

    let out = refused(json!({ "answer": "Node" }), types);

    assert!(names(&out, "type `Node` is recursive"), "{out}");
}

#[test]
fn an_enum_without_other_is_refused() {
    let out = refused(json!({ "answer": "S" }), json!({ "S": { "enum": ["a"] } }));

    assert!(names(&out, "declares `other`"), "{out}");
}

#[test]
fn a_tagged_union_without_a_unit_other_is_refused() {
    let types = json!({ "U": { "union": { "a": "string" }, "tag": "kind" } });

    let out = refused(json!({ "answer": "U" }), types);

    assert!(names(&out, "names a unit variant as `other`"), "{out}");
}

#[test]
fn a_bytes_answer_outside_the_bytes_envelope_is_refused() {
    let out = refused(json!({ "answer": "bytes" }), json!({}));

    assert!(names(&out, "goes with the `bytes` envelope"), "{out}");
}

#[test]
fn unit_inside_a_type_is_refused() {
    let out = refused(json!({ "answer": "[unit]" }), json!({}));

    assert!(names(&out, "only whole answers"), "{out}");
}

#[test]
fn omitting_none_from_a_field_that_cannot_be_none_is_refused() {
    let types = json!({ "J": { "fields": { "id": { "type": "string", "omit": "none" } } } });

    let out = refused(json!({ "answer": "J" }), types);

    assert!(names(&out, "`omit: none` is for a `T?` field"), "{out}");
}

#[test]
fn a_type_named_like_the_generated_code_is_refused() {
    let out = refused(
        json!({ "answer": "Peer" }),
        json!({ "Peer": { "fields": {} } }),
    );

    assert!(names(&out, "not Point, Peer or Provider"), "{out}");
}

#[test]
fn two_keys_becoming_the_same_rust_field_are_refused() {
    let types = json!({ "J": { "fields": { "aB": "string", "a_b": "string" } } });

    let out = refused(json!({ "answer": "J" }), types);

    assert!(names(&out, "two names become `a_b` in Rust"), "{out}");
}

#[test]
fn a_method_named_like_a_peer_constructor_is_refused() {
    let points = json!({ "job": { "version": 1, "revision": 1, "answers": "one", "methods": { "all": { "answer": "unit" } } } });

    let out = expand(points, json!({}));

    assert!(
        names(&out, "the generated Peer already takes that name"),
        "{out}"
    );
}

#[test]
fn a_file_naming_another_definer_is_refused() {
    let file = json!({ "definer": "tv.kroma.other", "points": {} }).to_string();

    let out = expansion(&file, DEFINER);

    assert!(names(&out, "the file defines `tv.kroma.other`"), "{out}");
}

#[test]
fn a_file_that_is_not_json_is_refused() {
    let out = expansion("{ points", DEFINER);

    assert!(names(&out, "not JSON"), "{out}");
}
