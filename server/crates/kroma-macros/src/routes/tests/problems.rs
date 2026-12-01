use super::*;

fn names(out: &str, problem: &str) -> bool {
    let problem: String = problem.split_whitespace().collect();
    out.starts_with("::core::compile_error!") && out.contains(&problem)
}

fn refuses_each<const N: usize>(cases: [(&str, &str); N], expand: impl Fn(&str) -> String) {
    for (case, problem) in cases {
        let out = expand(case);

        assert!(names(&out, problem), "{case}: {out}");
    }
}

#[test]
fn a_handler_a_route_cannot_call_is_refused() {
    let cases = [
        ("fn p() {}", "is an `async fn`"),
        ("async fn p<T>() {}", "takes no generic parameters"),
        ("async fn p(self) {}", "a free function, not a method"),
        ("async fn p(&self) {}", "a free function, not a method"),
        (
            "async fn p(a: u32) -> impl IntoResponse {}",
            "names the type it answers",
        ),
        (
            "async fn p(b: u32) {}",
            "the handler takes an argument named `a`",
        ),
        ("struct S;", "expected `fn`"),
    ];

    refuses_each(cases, |item| route("POST", r#""/{a}""#, item));
}

#[test]
fn a_body_where_a_route_takes_none_is_refused() {
    let cases = [
        ("GET", "async fn p(body: Note) {}"),
        ("DELETE", "async fn p(body: Note) {}"),
        ("POST", "async fn p(a: Note, b: Note) {}"),
    ];

    for (method, item) in cases {
        let out = route(method, r#""/x""#, item);

        assert!(names(&out, "one JSON body"), "{method} {item}: {out}");
    }
}

#[test]
fn a_route_attribute_spelled_wrong_is_refused() {
    let cases = [
        (r#""x""#, "starts with `/`, and `x` does not"),
        (
            r#""/{a}/{a}""#,
            "`{a}` in `/{a}/{a}` is not a parameter of its own",
        ),
        (r#""/{}""#, "`{}` in `/{}` is not a parameter of its own"),
        (r#""/x", role = "admin""#, "once, `requires"),
        (
            r#""/x", requires = "Settings Manage""#,
            "is not a permission key",
        ),
        (r#""/x", requires = "a..b""#, "is not a permission key"),
        ("3", "expected string literal"),
    ];

    refuses_each(cases, |attr| route("GET", attr, "async fn p() {}"));
}

#[test]
fn a_type_wire_cannot_describe_is_refused() {
    let shape = "a newtype, or an enum of unit variants";
    let cases = [
        ("struct S(u32, u32);", shape),
        ("struct S;", shape),
        ("union U { a: u32 }", shape),
        ("enum E { A(u32) }", shape),
        ("enum E { A { b: u32 } }", shape),
        ("struct S<T> { a: T }", "without generic parameters"),
        ("struct S<'a> { a: &'a str }", "without generic parameters"),
        ("struct S { #[serde(flatten)] a: u32 }", "a flattened field"),
        ("fn f() {}", "expected one of: `struct`, `enum`, `union`"),
    ];

    refuses_each(cases, wire);
}

#[test]
fn a_serde_attribute_spelled_wrong_is_refused() {
    let cases = [
        (
            r#"#[serde(rename_all = "Title Case")] struct S { a: u32 }"#,
            "no such `rename_all` rule",
        ),
        (
            "#[serde(rename_all = 3)] struct S { a: u32 }",
            "expected string literal",
        ),
        (
            "struct S { #[serde(rename = 3)] a: u32 }",
            "expected string literal",
        ),
        (
            "enum E { #[serde(rename = 1)] A }",
            "expected string literal",
        ),
        (
            "#[serde(transparent = 3)] struct S { a: u32 }",
            "expected `,`",
        ),
        (
            "struct S { #[serde(skip_serializing_if = 1 +)] a: u32 }",
            "expected an expression",
        ),
        (
            "struct S { #[serde(with(a = 1 +))] a: u32 }",
            "expected an expression",
        ),
        ("struct S { #[serde = 3] a: u32 }", "expected parentheses"),
    ];

    refuses_each(cases, wire);
}

#[test]
fn a_dto_spelled_wrong_is_refused() {
    let cases = [
        (("x", "struct S { a: u32 }"), "takes no arguments"),
        (("", "#[derive(Debug = 3)] struct S;"), "expected `,`"),
        (
            ("", "fn f() {}"),
            "expected one of: `struct`, `enum`, `union`",
        ),
    ];

    for ((attr, item), problem) in cases {
        let out = dto(attr, item);

        assert!(names(&out, problem), "{item}: {out}");
    }
}

#[test]
fn routes_that_are_not_paths_are_refused() {
    let out = collect("1");

    assert!(names(&out, "expected identifier"), "{out}");
}
