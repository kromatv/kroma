use std::collections::BTreeMap;

use serde::{Deserialize, Deserializer};
use serde_json::Value;

const MAX_NOTES: usize = 10;
const MAX_NOTE_CHARS: usize = 300;

/// What changed for the people who use a module, one sentence a day, by date
/// (`2026-12-26`).
pub type News = BTreeMap<String, String>;

/// The newest notes of `said`, a manifest's or a registry's. One with no date,
/// no sentence, or one too long, is left out.
pub fn read_news(said: &Value) -> News {
    let mut notes: News = said
        .as_object()
        .into_iter()
        .flatten()
        .filter(|(date, _)| is_date(date))
        .filter_map(|(date, text)| Some((date.clone(), sentence(text)?)))
        .collect();
    while notes.len() > MAX_NOTES {
        notes.pop_first();
    }
    notes
}

pub(crate) fn readable<'de, D: Deserializer<'de>>(source: D) -> Result<News, D::Error> {
    Value::deserialize(source).map(|said| read_news(&said))
}

fn sentence(text: &Value) -> Option<String> {
    let text = text.as_str()?.trim();
    (!text.is_empty() && text.chars().count() <= MAX_NOTE_CHARS).then(|| text.to_string())
}

fn is_date(text: &str) -> bool {
    let digits =
        |part: &str, count| part.len() == count && part.bytes().all(|b| b.is_ascii_digit());
    let mut parts = text.split('-');
    let mut next = |count| parts.next().is_some_and(|part| digits(part, count));
    next(4) && next(2) && next(2) && parts.next().is_none()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{read_news, News};
    use crate::ModuleManifest;

    #[test]
    fn a_manifest_says_what_changed_in_each_language() {
        let manifest: ModuleManifest = serde_json::from_value(json!({
            "id": "a.b", "name": "AB", "version": "1.0.0",
            "news": { "2026-12-26": "Opens at once." },
            "translations": { "fr": { "news": { "2026-12-26": "S'ouvre aussitôt." } } }
        }))
        .unwrap();

        let sent = serde_json::to_value(&manifest).unwrap();

        assert_eq!(manifest.news["2026-12-26"], "Opens at once.");
        assert_eq!(
            sent["translations"]["fr"]["news"]["2026-12-26"],
            "S'ouvre aussitôt."
        );
    }

    #[test]
    fn a_manifest_with_no_news_sends_none() {
        let sent = serde_json::to_value(ModuleManifest::new("a.b", "AB", "1.0.0")).unwrap();

        assert!(sent.get("news").is_none());
    }

    #[test]
    fn a_note_with_no_date_or_no_sentence_is_left_out() {
        let read = read_news(&json!({
            "2026-12-26": " Opens at once. ",
            "2026-12-25": "  ",
            "2026-12-24": 7,
            "2026-12-23": "é".repeat(301),
            "2026/12/22": "Slashes.",
            "2026-12-2x": "A letter.",
            "2026-12-21-01": "Too much.",
            "2026-12": "Too little.",
            "yesterday": "A word.",
        }));

        assert_eq!(
            read,
            News::from([("2026-12-26".into(), "Opens at once.".into())])
        );
        assert_eq!(read_news(&json!("none")), News::new());
        assert_eq!(
            read_news(&json!({ "2026-12-23": "é".repeat(300) })).len(),
            1
        );
    }

    #[test]
    fn the_ten_newest_notes_are_kept() {
        let said: serde_json::Map<_, _> = (10..=21)
            .map(|day| (format!("2026-12-{day}"), json!("A note.")))
            .collect();

        let read = read_news(&said.into());

        assert_eq!(read.len(), 10);
        assert_eq!(read.keys().next().map(String::as_str), Some("2026-12-12"));
    }
}
