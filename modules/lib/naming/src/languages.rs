//! The language tags a naming template renders (`[EN+FR]`).

use kroma_primitives::language::language_code;

const NO_LANGUAGE: &[&str] = &["", "und", "unknown", "mis", "zxx"];

/// The two-letter upper code of a stream's language tag (`eng` -> `EN`,
/// `pt-BR` -> `PT`), or the tag itself in capitals for a language the server
/// does not know. `None` for undefined/unknown, so it drops out of the tag.
pub fn lang_code(lang: &str) -> Option<String> {
    let tag = lang.trim().to_ascii_lowercase();
    if NO_LANGUAGE.contains(&tag.as_str()) {
        return None;
    }
    let base = tag.split(['-', '_']).next().unwrap_or(&tag);
    Some(language_code(base).unwrap_or(base).to_uppercase())
}

/// Deduped and order-preserving.
pub fn lang_list<'a>(raw: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for code in raw.into_iter().filter_map(lang_code) {
        if !out.contains(&code) {
            out.push(code);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_spelling_of_a_language_gives_its_two_letter_code() {
        for (tag, code) in [
            ("eng", "EN"),
            ("EN", "EN"),
            ("  fra  ", "FR"),
            ("fre", "FR"),
            ("deu", "DE"),
            ("jpn", "JA"),
            ("zho", "ZH"),
            ("dut", "NL"),
            ("pt-BR", "PT"),
            ("Español", "ES"),
        ] {
            assert_eq!(lang_code(tag).as_deref(), Some(code), "{tag}");
        }
    }

    #[test]
    fn a_code_that_does_not_start_like_its_language_is_not_cut_to_two_letters() {
        for (tag, code) in [
            ("swe", "SV"),
            ("pol", "PL"),
            ("tur", "TR"),
            ("cze", "CS"),
            ("gre", "EL"),
        ] {
            assert_eq!(lang_code(tag).as_deref(), Some(code), "{tag}");
        }
    }

    #[test]
    fn a_language_the_server_does_not_know_is_written_as_it_came() {
        assert_eq!(lang_code("ben").as_deref(), Some("BEN"));
        assert_eq!(lang_code("is-IS").as_deref(), Some("IS"));
        assert_eq!(lang_code("x").as_deref(), Some("X"));
    }

    #[test]
    fn a_tag_that_names_no_language_gives_none() {
        for junk in ["", "und", "UND", "unknown", "mis", "zxx", "  "] {
            assert_eq!(lang_code(junk), None, "{junk:?}");
        }
    }

    #[test]
    fn a_list_names_each_language_once_in_order() {
        assert_eq!(
            lang_list(["eng", "en", "fre", "und", "xx", "fre"]),
            ["EN", "FR", "XX"]
        );
        assert!(lang_list(["und", "zxx"]).is_empty());
    }
}
