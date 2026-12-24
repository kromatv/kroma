//! `{name}` interpolation over a message template.

/// Replace `{name}` tokens in `template` from `vars` (`name` is `[A-Za-z0-9_]+`,
/// matching the TS `\{(\w+)\}`). Unknown tokens are kept verbatim; single pass,
/// so a substituted value is never re-scanned.
pub fn interpolate(template: &str, vars: &[(&str, &str)]) -> String {
    let mut out = String::with_capacity(template.len());
    let mut rest = template;
    while let Some((before, name, after)) = next_token(rest) {
        out.push_str(before);
        match value_of(name, vars) {
            Some(value) => out.push_str(value),
            None => out.extend(["{", name, "}"]),
        }
        rest = after;
    }
    out.push_str(rest);
    out
}

// The text before the next `{name}`, the name, and the text after it.
fn next_token(text: &str) -> Option<(&str, &str, &str)> {
    let (before, opened) = text.split_once('{')?;
    let (name, after) = opened.split_once('}')?;
    Some((before, name, after))
}

fn value_of<'a>(name: &str, vars: &[(&str, &'a str)]) -> Option<&'a str> {
    let is_token = !name.is_empty() && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_');
    vars.iter()
        .find(|(known, _)| is_token && *known == name)
        .map(|(_, value)| *value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interpolation_keeps_unknown_tokens() {
        assert_eq!(interpolate("hi {name}", &[("name", "Max")]), "hi Max");
        assert_eq!(
            interpolate("keep {unknown}", &[("name", "x")]),
            "keep {unknown}"
        );
        assert_eq!(interpolate("{a}", &[("a", "{b}"), ("b", "!")]), "{b}");
    }

    #[test]
    fn an_unclosed_placeholder_is_left_alone_rather_than_eating_the_rest() {
        // A translator typo must not truncate the sentence: whatever follows the
        // stray `{` is still shown.
        assert_eq!(
            interpolate("Salut {name", &[("name", "Ana")]),
            "Salut {name"
        );
        assert_eq!(interpolate("a {b c", &[]), "a {b c");
    }

    #[test]
    fn an_unknown_placeholder_is_left_visible_so_it_gets_noticed() {
        // Substituting an empty string would silently drop a word; leaving the
        // token shows a translator exactly what is missing.
        assert_eq!(interpolate("Salut {name}", &[]), "Salut {name}");
        assert_eq!(interpolate("{a} et {b}", &[("a", "x")]), "x et {b}");
    }
    #[test]
    fn only_letters_digits_and_underscores_name_a_token() {
        let vars = [
            ("first_name", "Ana"),
            ("a-b", "no"),
            ("", "no"),
            ("n2", "2"),
        ];

        assert_eq!(interpolate("{first_name} {n2}", &vars), "Ana 2");
        assert_eq!(interpolate("{a-b} {}", &vars), "{a-b} {}");
    }

    #[test]
    fn a_message_with_no_variable_is_kept_as_written() {
        assert_eq!(interpolate("Salut", &[("name", "Ana")]), "Salut");
        assert_eq!(interpolate("", &[]), "");
    }
}
