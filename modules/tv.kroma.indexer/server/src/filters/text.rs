use std::sync::LazyLock;

use regex::Regex;

static GROUP_NUMBER: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\$(\d+)").expect("a constant pattern"));

pub(crate) fn re_replace(value: &str, pattern: &str, replacement: &str) -> String {
    // `S$1E$2` is written for .NET, which ends a group's number at the first
    // letter. The regex crate reads `$1E` as a group named `1E`.
    let replacement = GROUP_NUMBER.replace_all(replacement, "$${$1}");
    match Regex::new(pattern) {
        Ok(re) => re.replace_all(value, &*replacement).into_owned(),
        Err(_) => value.to_string(),
    }
}

pub(super) fn trim(value: &str, args: &[String]) -> String {
    let trimmed = match args.first() {
        Some(cut) => value.trim_matches(|c| cut.contains(c)),
        None => value.trim(),
    };
    trimmed.to_string()
}

pub(super) fn replace(value: &str, from: &str, to: &str) -> String {
    value.replace(from, to)
}

// Split on a separator and take the element at `index` (negative counts from
// the end, Cardigann-style). Out-of-range yields the original value.
pub(super) fn split(value: &str, sep: &str, index: &str) -> String {
    if sep.is_empty() {
        return value.to_string();
    }
    let parts: Vec<&str> = value.split(sep).collect();
    let index: i64 = index.parse().unwrap_or(0);
    let from_start = if index < 0 {
        parts.len() as i64 + index
    } else {
        index
    };
    usize::try_from(from_start)
        .ok()
        .and_then(|i| parts.get(i).copied())
        .unwrap_or(value)
        .to_string()
}

// Returns the first capture group of `pattern` (or the whole match if the
// pattern has no groups), else empty.
pub(super) fn regexp_extract(value: &str, pattern: &str) -> String {
    match Regex::new(pattern) {
        Ok(re) => match re.captures(value) {
            Some(caps) => caps
                .get(1)
                .or_else(|| caps.get(0))
                .map(|m| m.as_str().to_string())
                .unwrap_or_default(),
            None => String::new(),
        },
        Err(_) => value.to_string(),
    }
}

// Keeps the value only if it is one of the comma-separated allowed values
// (case-insensitive), else empty. Used to whitelist e.g. genres.
pub(super) fn validate(value: &str, allowed: &str) -> String {
    let ok = allowed
        .split(',')
        .map(str::trim)
        .any(|a| a.eq_ignore_ascii_case(value.trim()));
    if ok {
        value.to_string()
    } else {
        String::new()
    }
}

pub(super) fn valid_filename(value: &str) -> String {
    value.replace(['<', '>', ':', '"', '/', '\\', '|', '?', '*'], "")
}

const BASE_LETTERS: &[(&str, char)] = &[
    ("àáâãäå", 'a'),
    ("ÀÁÂÃÄÅ", 'A'),
    ("èéêë", 'e'),
    ("ÈÉÊË", 'E'),
    ("ìíîï", 'i'),
    ("ÌÍÎÏ", 'I'),
    ("òóôõö", 'o'),
    ("ÒÓÔÕÖ", 'O'),
    ("ùúûü", 'u'),
    ("ÙÚÛÜ", 'U'),
    ("ñ", 'n'),
    ("Ñ", 'N'),
    ("ç", 'c'),
    ("Ç", 'C'),
    ("ýÿ", 'y'),
];

// Strips common Latin diacritics (à->a, é->e, ü->u, ñ->n…). A pragmatic table,
// not full Unicode normalization.
pub(super) fn remove_diacritics(value: &str) -> String {
    value.chars().map(base_letter).collect()
}

fn base_letter(letter: char) -> char {
    BASE_LETTERS
        .iter()
        .find(|(accented, _)| accented.contains(letter))
        .map_or(letter, |(_, base)| *base)
}

#[cfg(test)]
mod tests {
    use crate::filters::tests::{f, run};

    #[test]
    fn validate_and_filename() {
        assert_eq!(
            run("Action", &[f("validate", &["Action, Drama"])]),
            "Action"
        );
        assert_eq!(run("Nope", &[f("validate", &["Action, Drama"])]), "");
        assert_eq!(run("a/b:c", &[f("validfilename", &[])]), "abc");
    }

    #[test]
    fn a_letter_after_the_number_of_a_group_is_written_as_it_is() {
        let pattern = r"Сезон: (\d+) / Серии: (\d+(?:-\d+)?) из (\d+)";
        let season_and_episodes = f("re_replace", &[pattern, "S$1E$2 of $3"]);

        let title = run(
            "Дюна: Пророчество (Сезон: 1 / Серии: 1-6 из 6)",
            &[season_and_episodes],
        );

        assert_eq!(title, "Дюна: Пророчество (S1E1-6 of 6)");
    }

    #[test]
    fn diacritics_filter() {
        assert_eq!(run("Amélie Café", &[f("diacritics", &[])]), "Amelie Cafe");
        assert_eq!(run("ÀÉÎÕÜ Ñ Ç", &[f("diacritics", &[])]), "AEIOU N C");
        assert_eq!(
            run("àáâãäå ìíîï òóôõö ùúûü ñ ç ýÿ", &[f("diacritics", &[])]),
            "aaaaaa iiii ooooo uuuu n c yy"
        );
    }

    #[test]
    fn split_edge_cases() {
        assert_eq!(run("abc", &[f("split", &["", "0"])]), "abc");
        assert_eq!(run("a/b", &[f("split", &["/", "9"])]), "a/b");
        assert_eq!(run("a/b", &[f("split", &["/", "-9"])]), "a/b");
        assert_eq!(run("a/b/c", &[f("split", &["/", "notnum"])]), "a");
    }

    #[test]
    fn regexp_extract_group_whole_match_and_errors() {
        assert_eq!(run("abc123def", &[f("regexp", &["\\d+"])]), "123");
        assert_eq!(run("abc", &[f("regexp", &["\\d+"])]), "");
        assert_eq!(run("abc", &[f("regexp", &["("])]), "abc");
    }
}
