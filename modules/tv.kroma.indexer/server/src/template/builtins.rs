use std::cmp::Ordering;

use crate::context::Value;
use crate::filters;

use super::printf::sprintf;

pub(super) type Builtin = fn(&[Value]) -> Value;

const BUILTINS: &[(&str, Builtin)] = &[
    ("join", join),
    ("re_replace", re_replace),
    ("replace", replace),
    ("not", not),
    ("and", |args| first_that(args, |arg| !arg.truthy(), true)),
    ("or", |args| first_that(args, Value::truthy, false)),
    ("eq", |args| Value::Bool(equal(args))),
    ("ne", |args| Value::Bool(!equal(args))),
    ("lt", |args| Value::Bool(ordered(args, Ordering::is_lt))),
    ("le", |args| Value::Bool(ordered(args, Ordering::is_le))),
    ("gt", |args| Value::Bool(ordered(args, Ordering::is_gt))),
    ("ge", |args| Value::Bool(ordered(args, Ordering::is_ge))),
    ("printf", |args| {
        Value::Str(sprintf(&text(args, 0), args.get(1..).unwrap_or_default()))
    }),
];

pub(super) fn builtin(name: &str) -> Option<Builtin> {
    BUILTINS
        .iter()
        .find_map(|(known, run)| (*known == name).then_some(*run))
}

fn text(args: &[Value], i: usize) -> String {
    args.get(i).map(Value::render).unwrap_or_default()
}

fn join(args: &[Value]) -> Value {
    Value::Str(match args.first() {
        Some(Value::List(items)) => items.join(&text(args, 1)),
        _ => text(args, 0),
    })
}

fn re_replace(args: &[Value]) -> Value {
    Value::Str(filters::re_replace(
        &text(args, 0),
        &text(args, 1),
        &text(args, 2),
    ))
}

fn replace(args: &[Value]) -> Value {
    Value::Str(text(args, 0).replace(&text(args, 1), &text(args, 2)))
}

fn not(args: &[Value]) -> Value {
    Value::Bool(!args.first().is_some_and(Value::truthy))
}

fn first_that(args: &[Value], decides: fn(&Value) -> bool, when_empty: bool) -> Value {
    args.iter()
        .find(|arg| decides(arg))
        .or(args.last())
        .cloned()
        .unwrap_or(Value::Bool(when_empty))
}

fn equal(args: &[Value]) -> bool {
    match args {
        [Value::Bool(a), Value::Bool(b), ..] => a == b,
        [a, b, ..] => a.render() == b.render(),
        _ => false,
    }
}

fn ordered(args: &[Value], holds: fn(Ordering) -> bool) -> bool {
    let [a, b, ..] = args else {
        return false;
    };
    let (a, b) = (a.render(), b.render());
    let ordering = match (a.parse::<f64>(), b.parse::<f64>()) {
        (Ok(a), Ok(b)) => a.partial_cmp(&b),
        _ => Some(a.cmp(&b)),
    };
    ordering.is_some_and(holds)
}

#[cfg(test)]
mod tests {
    use super::super::render;
    use super::super::test_support::ctx;
    use crate::context::Context;

    #[test]
    fn and_or_grouping() {
        let t = "{{ if and (.Keywords) (eq .Config.disablesort .False) }}Y{{ else }}N{{ end }}";
        assert_eq!(render(t, &ctx()), "Y");
    }

    #[test]
    fn join_categories() {
        assert_eq!(
            render("cat={{ join .Categories \",\" }}", &ctx()),
            "cat=1,3"
        );
    }

    #[test]
    fn re_replace_call() {
        // Cardigann funcs are input-first: `re_replace <input> <pat> <repl>`.
        let t = "{{ re_replace .Keywords \"[0-9]+\" \"\" }}";
        assert_eq!(render(t, &ctx()), "the matrix ");
    }

    #[test]
    fn replace_not_and_or() {
        // Cardigann funcs are input-first: replace <input> <old> <new>.
        assert_eq!(
            render(r#"{{ replace "hello" "l" "L" }}"#, &Context::default()),
            "heLLo"
        );
        // not inverts truthiness of a bool config.
        assert_eq!(
            render(
                "{{ if not .Config.freeleech }}Y{{ else }}N{{ end }}",
                &ctx()
            ),
            "Y"
        );
        // or returns the first truthy arg (fallback for a missing field).
        assert_eq!(
            render(r#"{{ or .Config.missing "fb" }}"#, &Context::default()),
            "fb"
        );
        // and returns the first falsy arg.
        assert_eq!(render(r#"{{ and "a" "" }}"#, &Context::default()), "");
    }

    #[test]
    fn comparisons_numeric_and_lexicographic() {
        let d = Context::default();
        // Both parse as numbers -> numeric comparison.
        assert_eq!(
            render(r#"{{ if lt "5" "10" }}Y{{ else }}N{{ end }}"#, &d),
            "Y"
        );
        assert_eq!(
            render(r#"{{ if gt "10" "5" }}Y{{ else }}N{{ end }}"#, &d),
            "Y"
        );
        assert_eq!(
            render(r#"{{ if le "5" "5" }}Y{{ else }}N{{ end }}"#, &d),
            "Y"
        );
        assert_eq!(
            render(r#"{{ if ge "5" "6" }}Y{{ else }}N{{ end }}"#, &d),
            "N"
        );
        // Non-numeric -> lexicographic comparison.
        assert_eq!(
            render(r#"{{ if lt "apple" "banana" }}Y{{ else }}N{{ end }}"#, &d),
            "Y"
        );
        assert_eq!(
            render(r#"{{ if ne "a" "b" }}Y{{ else }}N{{ end }}"#, &d),
            "Y"
        );
    }

    #[test]
    fn or_falls_back_to_its_last_argument_when_nothing_is_truthy() {
        let d = Context::default();
        assert_eq!(render(r#"{{ or "" "fallback" }}"#, &d), "fallback");
        assert_eq!(render(r#"{{ or .Config.a .Config.b }}"#, &d), "");
    }

    #[test]
    fn a_comparison_missing_an_operand_is_false_rather_than_a_parse_error() {
        let c = ctx();
        assert_eq!(
            render("{{ if eq .Keywords }}Y{{ else }}N{{ end }}", &c),
            "N"
        );
        assert_eq!(render(r#"{{ if lt "5" }}Y{{ else }}N{{ end }}"#, &c), "N");
        assert_eq!(
            render(r#"{{ if lt "NaN" "5" }}Y{{ else }}N{{ end }}"#, &c),
            "N"
        );
    }
}
