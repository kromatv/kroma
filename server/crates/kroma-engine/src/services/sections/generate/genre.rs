const ALIASES: [(&str, &str); 7] = [
    ("scifi", "sciencefiction"),
    ("sf", "sciencefiction"),
    ("kids", "family"),
    ("children", "family"),
    ("docu", "documentary"),
    ("animated", "animation"),
    ("anime", "animation"),
];

pub(super) fn canonical_genre(raw: &str, vocabulary: &[String]) -> Option<String> {
    let key = stem(raw);
    if key.is_empty() {
        return None;
    }
    vocabulary.iter().find(|genre| stem(genre) == key).cloned()
}

fn stem(genre: &str) -> String {
    let letters: String = genre
        .to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect();
    let folded = ALIASES
        .iter()
        .find(|(alias, _)| *alias == letters)
        .map_or(letters.as_str(), |(_, genre)| genre);
    match folded.strip_suffix("ies") {
        Some(base) => format!("{base}y"),
        None => folded.trim_end_matches('s').to_string(),
    }
}
