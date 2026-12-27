use serde::Deserialize;
use serde::de::value::BytesDeserializer;
use serde_json::{Value, json};

use super::*;

fn refused(method: Value, types: Value) -> String {
    expand(one_method(method), types)
}

fn names(out: &str, problem: &str) -> bool {
    out.starts_with("compile_error!") && out.contains(problem)
}

fn refuses_each<const N: usize>(cases: [(Value, &str); N], expand: impl Fn(Value) -> String) {
    for (case, problem) in cases {
        let out = expand(case);

        assert!(names(&out, problem), "{problem}: {out}");
    }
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

#[test]
fn a_method_spelled_wrong_is_refused_with_what_is_wrong() {
    let cases = [
        (
            json!({ "answer": "text" }),
            "neither a type the grammar knows nor a type name",
        ),
        (
            json!({ "answer": "unit", "envelope": "stream" }),
            "`envelope` is result, bare or bytes, not `stream`",
        ),
        (
            json!({ "answer": "unit", "limits": { "bytes": 1 } }),
            "method `run`, limits: unknown key `bytes`",
        ),
        (
            json!({ "answer": "unit", "limits": { "seconds": -1 } }),
            "`seconds` is not a whole number",
        ),
        (
            json!({ "answer": "unit", "limits": { "seconds": "soon" } }),
            "`seconds` is not a whole number",
        ),
        (
            json!({ "answer": "unit", "examples": {} }),
            "`examples` is a list",
        ),
        (json!({ "answer": 3 }), "`answer` is not a string"),
        (json!({ "answer": "string??" }), "is optional twice"),
        (
            json!({ "answer": "unit", "ask": "text" }),
            "method `run`: `text` is neither a type",
        ),
        (
            json!({ "answer": "unit", "optional": "yes" }),
            "`optional` is not true or false",
        ),
    ];

    refuses_each(cases, |method| refused(method, json!({})));
}

#[test]
fn a_type_spelled_wrong_is_refused_with_what_is_wrong() {
    let field = |spec: Value| json!({ "S": { "fields": { "a": spec } } });
    let tagged = |a: Value| json!({ "S": { "union": { "a": a, "z": "unit" }, "tag": "kind", "other": "z" } });
    let cases = [
        (
            json!({ "S": { "doc": "no shape" } }),
            "has none of `fields`, `enum` or `union`",
        ),
        (
            json!({ "S": { "enum": ["a"], "other": "b" } }),
            "`other` is not one of its values",
        ),
        (
            json!({ "S": { "enum": "a", "other": "a" } }),
            "`enum` is a list of strings",
        ),
        (
            json!({ "S": { "fields": [] } }),
            "type `S`: `fields` is not an object",
        ),
        (
            json!({ "S": { "union": [] } }),
            "type `S`: `union` is not an object",
        ),
        (
            json!({ "S": { "union": { "a": 3 } } }),
            "variant `a` is \\\"unit\\\", a type, or",
        ),
        (
            field(json!({ "type": "string", "omit": "never" })),
            "`omit` is none or empty, not `never`",
        ),
        (
            field(json!({ "type": "string", "deprecated": 3 })),
            "`deprecated` is true or a string",
        ),
        (
            field(json!({ "type": "string", "aliases": [1] })),
            "`aliases` is a list of strings",
        ),
        (
            json!({ "S": { "union": { "a": "unit" }, "other": "a" } }),
            "only a tagged union takes `other`",
        ),
        (
            tagged(json!("string")),
            "a tagged union wraps only a struct type",
        ),
        (
            tagged(json!({ "fields": { "kind": "string" } })),
            "neither `secret` nor the tag",
        ),
    ];

    refuses_each(cases, |types| refused(json!({ "answer": "S" }), types));
}

#[test]
fn a_point_spelled_wrong_is_refused_with_what_is_wrong() {
    let point = |version: u64, answers: &str, methods: Value| json!({ "job": { "version": version, "revision": 1, "answers": answers, "methods": methods } });
    let run = json!({ "run": { "answer": "unit" } });
    let cases = [
        (
            point(1, "some", run.clone()),
            "`answers` is one, named or every, not `some`",
        ),
        (point(0, "one", run), "`version` and `revision` start at 1"),
        (point(1, "one", json!({})), "point `job` has no method"),
        (
            point(1, "one", json!([])),
            "point `job`: `methods` is not an object",
        ),
        (
            json!({ "Job": { "version": 1, "revision": 1, "answers": "one" } }),
            "a point name is lowercase",
        ),
        (
            point(1, "one", json!({ "Run": { "answer": "unit" } })),
            "a method name is lowercase",
        ),
    ];

    refuses_each(cases, |points| expand(points, json!({})));
}

#[test]
fn a_value_that_is_no_json_is_refused_for_what_it_is() {
    let bytes = BytesDeserializer::<serde_json::Error>::new(b"points");

    let refused = json::Value::deserialize(bytes).err().unwrap();

    assert_eq!(refused.to_string(), "invalid type: byte array, expected JSON");
}
