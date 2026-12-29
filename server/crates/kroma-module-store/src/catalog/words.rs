use kroma_module_manifest::{read_news, News, Translations, Words};
use serde_json::Value;

const MAX_LANGUAGES: usize = 32;
const MAX_WORD_CHARS: usize = 1000;
const MAX_TAG_LEN: usize = 35;
const MAX_SETUP: usize = 32;
const MAX_DATE_LEN: usize = 40;
const DAY: &str = "0000-00-00";

pub(super) fn tagline(row: &Value) -> Option<String> {
    row.get("tagline").and_then(Value::as_str).and_then(bounded)
}

pub(super) fn news(row: &Value) -> News {
    row.get("news").map(read_news).unwrap_or_default()
}

/// When a version came out, as the date and time its registry wrote.
pub(super) fn released_at(row: &Value) -> Option<String> {
    let written = row.get("releasedAt")?.as_str()?.trim();
    let is_date = written.len() <= MAX_DATE_LEN
        && written.len() >= DAY.len()
        && written
            .bytes()
            .zip(DAY.bytes())
            .all(|(is, shape)| if shape == b'0' { is.is_ascii_digit() } else { is == shape });
    is_date.then(|| written.to_string())
}

pub(super) fn translations(row: &Value) -> Translations {
    let Some(by_language) = row.get("translations").and_then(Value::as_object) else {
        return Translations::new();
    };
    by_language
        .iter()
        .filter(|(tag, _)| is_language(tag))
        .map(|(tag, words)| (tag.clone(), words_of(words)))
        .filter(|(_, words)| *words != Words::default())
        .take(MAX_LANGUAGES)
        .collect()
}

/// The modules a descriptor offers a server's guided setup, in its order, each
/// once.
pub(super) fn setup(descriptor: &Value) -> Vec<String> {
    let mut offered: Vec<String> = Vec::new();
    let ids = descriptor.get("setup").and_then(Value::as_array);
    for id in ids.into_iter().flatten().filter_map(Value::as_str) {
        if offered.len() < MAX_SETUP && !offered.iter().any(|held| held == id) {
            offered.push(id.to_string());
        }
    }
    offered
}

fn words_of(words: &Value) -> Words {
    let word = |key: &str| words.get(key).and_then(Value::as_str).and_then(bounded);
    Words {
        name: word("name"),
        description: word("description"),
        tagline: word("tagline"),
        news: news(words),
    }
}

fn bounded(text: &str) -> Option<String> {
    let text = text.trim();
    (!text.is_empty() && text.chars().count() <= MAX_WORD_CHARS).then(|| text.to_string())
}

pub(crate) fn is_language(tag: &str) -> bool {
    let mut parts = tag.split('-');
    let primary = parts.next().unwrap_or_default();
    let subtag = |part: &str| {
        (1..=8).contains(&part.len()) && part.bytes().all(|b| b.is_ascii_alphanumeric())
    };
    tag.len() <= MAX_TAG_LEN
        && (2..=3).contains(&primary.len())
        && primary.bytes().all(|b| b.is_ascii_lowercase())
        && parts.all(subtag)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_release_date_is_kept_as_written_when_it_is_one() {
        let read = |written: &str| released_at(&json!({ "releasedAt": written }));

        assert_eq!(read("2026-12-24T10:00:00Z").as_deref(), Some("2026-12-24T10:00:00Z"));
        assert_eq!(read(" 2026-12-24 ").as_deref(), Some("2026-12-24"));
        assert_eq!(
            ["yesterday", "24-12-2026", "2026-12", &format!("2026-12-24{}", "0".repeat(31))].map(read),
            [None, None, None, None]
        );
        assert_eq!(released_at(&json!({ "releasedAt": 1 })), None);
    }

    #[test]
    fn a_text_a_date_and_a_language_are_kept_up_to_their_limit_and_not_past_it() {
        let date = |more: usize| {
            let written = format!("{DAY}{}", "0".repeat(MAX_DATE_LEN - DAY.len() + more));
            released_at(&json!({ "releasedAt": written })).is_some()
        };
        let word = |more: usize| bounded(&"a".repeat(MAX_WORD_CHARS + more)).is_some();
        let tag = |more: usize| {
            is_language(&format!(
                "en-1234567-1234567-1234567-1234567{}",
                "8".repeat(more)
            ))
        };

        assert_eq!((date(0), date(1)), (true, false));
        assert_eq!((word(0), word(1)), (true, false));
        assert_eq!((tag(1), tag(2)), (true, false));
    }

    #[test]
    fn a_setup_offers_32_modules_at_most() {
        let ids: Vec<String> = (0..=MAX_SETUP)
            .map(|n| format!("tv.example.m{n}"))
            .collect();

        let offered = setup(&json!({ "setup": ids }));

        assert_eq!(offered, ids[..MAX_SETUP]);
    }
}
