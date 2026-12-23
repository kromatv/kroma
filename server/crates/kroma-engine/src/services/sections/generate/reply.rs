use std::collections::HashSet;

use serde::Deserialize;

use super::genre::canonical_genre;
use super::{Form, GenSection, Localized, MAX_SECTIONS};
use crate::i18n;

#[derive(Deserialize)]
struct LlmOut {
    #[serde(default)]
    profile: String,
    #[serde(default)]
    sections: Vec<LlmSection>,
}

#[derive(Deserialize)]
struct LlmSection {
    #[serde(default)]
    title: Localized,
    #[serde(default)]
    query: String,
    #[serde(default)]
    reason: Localized,
    #[serde(default)]
    genres: Vec<String>,
    #[serde(default)]
    form: Form,
}

/// Parse a model reply into `(profile, sections)`. Tolerant of code fences and
/// surrounding prose: extracts the outermost `{…}` and validates each section.
pub fn parse_response(
    text: &str,
    vocabulary: &[String],
) -> anyhow::Result<(String, Vec<GenSection>)> {
    let json =
        outermost(text, ['{', '}']).ok_or_else(|| anyhow::anyhow!("no JSON object in reply"))?;
    let out: LlmOut = crate::services::llm::from_model_json(json)?;
    let mut kept = Kept::default();
    for section in out.sections {
        kept.take(section, vocabulary);
        if kept.sections.len() >= MAX_SECTIONS {
            break;
        }
    }
    Ok((out.profile.trim().to_string(), kept.sections))
}

#[derive(Default)]
struct Kept {
    sections: Vec<GenSection>,
    keys: HashSet<String>,
    headings: HashSet<String>,
}

impl Kept {
    fn take(&mut self, section: LlmSection, vocabulary: &[String]) {
        let query = section.query.trim();
        let title = section.title.trimmed_and_capped();
        if title.is_blank() || query.is_empty() {
            return;
        }
        let key = self.key_for(query);
        if self.repeats(&key, &title) {
            return;
        }
        let genres = section.genres.iter();
        self.sections.push(GenSection {
            key,
            title,
            query: query.to_string(),
            reason: section.reason.trimmed_and_capped(),
            genres: genres
                .filter_map(|genre| canonical_genre(genre, vocabulary))
                .collect(),
            form: section.form,
        });
    }

    // Keyed off the query, which is English whatever the reader speaks: a key
    // cut from the title would change with the language it was read in.
    fn key_for(&self, query: &str) -> String {
        let key = slug(query);
        if key.is_empty() {
            format!("s{}", self.sections.len() + 1)
        } else {
            key
        }
    }

    fn repeats(&mut self, key: &str, title: &Localized) -> bool {
        let heading = slug(title.get(i18n::DEFAULT_LOCALE));
        !self.keys.insert(key.to_string())
            || (!heading.is_empty() && !self.headings.insert(heading))
    }
}

pub(crate) fn outermost(text: &str, [open, close]: [char; 2]) -> Option<&str> {
    let start = text.find(open)?;
    let end = text.rfind(close)?;
    (end > start).then(|| &text[start..=end])
}

/// ASCII slug for a section key (`"Neon Noir Nights"` → `"neon-noir-nights"`).
pub(crate) fn slug(s: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for c in s.chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    out.trim_matches('-').to_string()
}
