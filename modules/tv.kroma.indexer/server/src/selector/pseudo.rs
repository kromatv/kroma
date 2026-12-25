// `:contains("term")` is jQuery's, which no CSS engine has: it leaves the selector and becomes a
// text filter.
pub(super) fn strip_contains(selector: &str) -> (String, Vec<String>) {
    let mut clean = String::new();
    let mut terms = Vec::new();
    let mut rest = selector;
    while let Some((before, after)) = rest.split_once(":contains(") {
        let (argument, tail) = split_group(after).unwrap_or((after, ""));
        let term = argument.trim().trim_matches(['"', '\'']);
        if !term.is_empty() {
            terms.push(term.to_string());
        }
        clean.push_str(before);
        rest = tail;
    }
    clean.push_str(rest);
    (clean, terms)
}

// Last-resort fallback for engines that can't parse `:has(...)`. Best-effort:
// drops the whole `:has(...)` group.
pub(super) fn strip_has(selector: &str) -> String {
    let mut clean = String::new();
    let mut rest = selector;
    while let Some((before, after)) = rest.split_once(":has(") {
        clean.push_str(before);
        rest = split_group(after).map_or(after, |(_, tail)| tail);
    }
    clean.push_str(rest);
    clean
}

fn split_group(opened: &str) -> Option<(&str, &str)> {
    let mut depth = 1;
    for (at, c) in opened.char_indices() {
        match c {
            '(' => depth += 1,
            ')' => depth -= 1,
            _ => {}
        }
        if depth == 0 {
            return Some((&opened[..at], &opened[at + 1..]));
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strip_contains_is_utf8_safe() {
        let (clean, terms) = strip_contains("tr:contains(\"Téléchargé\") td.name");
        assert_eq!(clean, "tr td.name");
        assert_eq!(terms, vec!["Téléchargé".to_string()]);
    }

    #[test]
    fn contains_terms_are_split_out_of_the_selector() {
        let (clean, terms) = strip_contains(r#"tr:contains("Download")"#);
        assert_eq!(clean, "tr");
        assert_eq!(terms, ["Download"]);

        let (clean, terms) = strip_contains("tr:contains(Download)");
        assert_eq!(clean, "tr");
        assert_eq!(terms, ["Download"]);
    }

    #[test]
    fn several_contains_terms_all_survive_and_the_rest_of_the_selector_is_kept() {
        let (clean, terms) = strip_contains(r#"table tr:contains("HD"):contains("x265") td.name"#);
        assert_eq!(clean, "table tr td.name");
        assert_eq!(terms, ["HD", "x265"]);
    }

    #[test]
    fn a_contains_term_with_parentheses_inside_it_is_read_whole() {
        let (clean, terms) = strip_contains(r#"tr:contains("Movie (2020) 1080p")"#);
        assert_eq!(clean, "tr");
        assert_eq!(terms, ["Movie (2020) 1080p"]);
    }

    #[test]
    fn a_non_ascii_contains_term_does_not_corrupt_the_selector() {
        let (clean, terms) = strip_contains(r#"tr:contains("Téléchargé")"#);
        assert_eq!(clean, "tr");
        assert_eq!(terms, ["Téléchargé"]);

        let (clean, terms) = strip_contains(r#"td.名前:contains("ダウンロード") a"#);
        assert_eq!(clean, "td.名前 a");
        assert_eq!(terms, ["ダウンロード"]);
    }

    #[test]
    fn a_selector_with_no_contains_is_returned_untouched() {
        let (clean, terms) = strip_contains("table tr td.name a");
        assert_eq!(clean, "table tr td.name a");
        assert!(terms.is_empty());
    }

    #[test]
    fn has_groups_are_dropped_whole_for_engines_that_cannot_parse_them() {
        assert_eq!(strip_has("tr:has(a.download)"), "tr");
        assert_eq!(
            strip_has("table tr:has(td.seeds) td.name"),
            "table tr td.name"
        );
    }

    #[test]
    fn a_nested_has_group_is_dropped_whole() {
        assert_eq!(strip_has("tr:has(td:nth-child(2)) a"), "tr a");
    }

    #[test]
    fn several_has_groups_are_all_dropped() {
        assert_eq!(strip_has("tr:has(a):has(td.x) span"), "tr span");
    }

    #[test]
    fn a_selector_with_no_has_is_returned_untouched() {
        assert_eq!(strip_has("table tr td a"), "table tr td a");
        assert_eq!(strip_has(""), "");
    }

    #[test]
    fn an_unterminated_has_group_does_not_hang_or_panic() {
        let out = strip_has("tr:has(a.download");
        assert!(out.len() <= "tr:has(a.download".len(), "{out}");
    }

    #[test]
    fn an_unterminated_contains_takes_the_rest_as_its_term() {
        let (clean, terms) = strip_contains(r#"tr:contains("Movie (2020)"#);

        assert_eq!(clean, "tr");
        assert_eq!(terms, ["Movie (2020)"]);
    }

    #[test]
    fn a_contains_with_nothing_in_it_asks_for_no_term() {
        let (clean, terms) = strip_contains(r#"tr:contains("") td"#);

        assert_eq!(clean, "tr td");
        assert!(terms.is_empty());
    }
}
