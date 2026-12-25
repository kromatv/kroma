use crate::context::Value;

// Minimal `printf`: supports `%s`, `%d`, `%v`, and zero-padded `%0Nd`.
pub(super) fn sprintf(format: &str, args: &[Value]) -> String {
    let mut out = String::new();
    let mut args = args.iter();
    let mut rest = format;
    while let Some((literal, after)) = rest.split_once('%') {
        let (spec, tail) = after.split_at(spec_end(after));
        let arg = args.next().map(Value::render).unwrap_or_default();
        out.push_str(literal);
        out.push_str(&convert(spec, arg));
        rest = tail;
    }
    out.push_str(rest);
    out
}

fn spec_end(after: &str) -> usize {
    after
        .find(|c: char| c.is_ascii_alphabetic())
        .map_or(after.len(), |verb| verb + 1)
}

fn convert(spec: &str, arg: String) -> String {
    if let Some(flags) = spec.strip_suffix('d') {
        return integer(flags, &arg);
    }
    if spec.ends_with(['s', 'v']) {
        return arg;
    }
    format!("%{spec}")
}

fn integer(flags: &str, arg: &str) -> String {
    let n: i64 = arg.parse().unwrap_or_default();
    let width: usize = flags.trim_start_matches('0').parse().unwrap_or_default();
    if flags.starts_with('0') {
        format!("{n:0width$}")
    } else {
        format!("{n:width$}")
    }
}

#[cfg(test)]
mod tests {
    use super::super::render;
    use crate::context::Context;

    #[test]
    fn printf_padding_and_empty_args() {
        // Explicit zero-pad flag vs a width that merely contains a 0 digit.
        assert_eq!(
            render("{{ printf \"%04d\" 5 }}", &Context::default()),
            "0005"
        );
        assert_eq!(
            render("{{ printf \"%10d\" 5 }}", &Context::default()),
            "         5"
        );
        assert_eq!(
            render("{{ printf \"%s-x\" \"a\" }}", &Context::default()),
            "a-x"
        );
        // Must not panic with no args.
        assert_eq!(render("{{ printf }}", &Context::default()), "");
    }

    #[test]
    fn printf_conversions_and_unknown_spec() {
        let d = Context::default();
        assert_eq!(
            render(r#"{{ printf "%v/%s/%d" "a" "b" "7" }}"#, &d),
            "a/b/7"
        );
        // Unknown verb prints its spec verbatim.
        assert_eq!(render(r#"{{ printf "%q" "x" }}"#, &d), "%q");
        // Width without a zero-pad flag pads with spaces.
        assert_eq!(render(r#"{{ printf "%3d" "7" }}"#, &d), "  7");
    }

    #[test]
    fn an_argument_that_is_not_a_whole_number_prints_as_zero() {
        assert_eq!(render(r#"{{ printf "%d" "x" }}"#, &Context::default()), "0");
    }
}
