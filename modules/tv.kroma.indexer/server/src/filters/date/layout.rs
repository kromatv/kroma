// Longest tokens first so `2006` isn't split.
const GO_TOKENS: &[(&str, &str)] = &[
    ("2006", "%Y"),
    ("January", "%B"),
    ("Monday", "%A"),
    ("-07:00", "%:z"),
    ("-0700", "%z"),
    ("15", "%H"),
    ("Jan", "%b"),
    ("Mon", "%a"),
    ("MST", "%Z"),
    (".000", "%.3f"),
    ("06", "%y"),
    ("01", "%m"),
    ("02", "%d"),
    ("_2", "%e"),
    ("03", "%I"),
    ("04", "%M"),
    ("05", "%S"),
    ("PM", "%p"),
];

// Translates a Go reference-time layout ("2006-01-02 15:04:05") into a chrono
// `strftime` format.
pub(super) fn go_layout_to_chrono(layout: &str) -> String {
    let mut out = String::new();
    let mut rest = layout;
    while let Some(literal) = rest.chars().next() {
        if let Some((specifier, tail)) = leading_token(rest) {
            out.push_str(specifier);
            rest = tail;
        } else {
            out.push(literal);
            rest = &rest[literal.len_utf8()..];
        }
    }
    out
}

fn leading_token(rest: &str) -> Option<(&'static str, &str)> {
    GO_TOKENS
        .iter()
        .find_map(|(token, specifier)| Some((*specifier, rest.strip_prefix(token)?)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn go_layout_to_chrono_translates_reference_tokens() {
        assert_eq!(go_layout_to_chrono("2006-01-02"), "%Y-%m-%d");
        assert_eq!(go_layout_to_chrono("15:04:05"), "%H:%M:%S");
        assert_eq!(go_layout_to_chrono("02/01/2006"), "%d/%m/%Y");
        assert_eq!(go_layout_to_chrono("January 2006"), "%B %Y");
        assert_eq!(go_layout_to_chrono("03:04 PM"), "%I:%M %p");
        assert_eq!(go_layout_to_chrono("-0700"), "%z");
        assert_eq!(go_layout_to_chrono("-07:00"), "%:z");
    }

    #[test]
    fn go_layout_to_chrono_keeps_non_ascii_literals_intact() {
        assert_eq!(go_layout_to_chrono("02 января 2006 г."), "%d января %Y г.");
        assert_eq!(
            go_layout_to_chrono("02.01.2006 à 15:04"),
            "%d.%m.%Y à %H:%M"
        );
    }
}
