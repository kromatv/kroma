//! Title cleaning: turn a raw filename/folder fragment into a clean
//! movie/show/episode title and pull out the year.

mod release;
mod year;

use std::ops::Range;

use release::release_cut_index;

/// Clean a movie/show title: drop its year and any release metadata, normalise
/// separators, collapse whitespace.
pub fn clean_title(raw: &str) -> String {
    title_and_year(raw).0
}

/// The year a movie or a show came out, as its name says it.
pub fn parse_year(name: &str) -> Option<u32> {
    title_and_year(name).1
}

/// A name split into its title and its year.
///
/// `(YYYY)` is the year wherever it stands. Without one it is the last year
/// before the release words, so that "Wonder Woman 1984 2020 1080p" and "1917
/// 2019" keep the number of their title. A name that is one number, "1923", is
/// a title.
pub(super) fn title_and_year(raw: &str) -> (String, Option<u32>) {
    // Every separator is one byte, as is the space it becomes: a span of `raw`
    // is the same in `spaced`.
    let spaced = normalize_separators(raw);
    let (name, release) = spaced.split_at(title_end(&spaced));
    let year = year::in_parentheses(raw).or_else(|| year::standing(name).next_back());
    let Some(year) = year else {
        let year = year::standing(release).next().map(|year| year.value);
        return (finalize(name), year);
    };
    match around(&spaced, year.span) {
        Some(title) => (title, Some(year.value)),
        None => (finalize(name), None),
    }
}

// Where the release words start. The first word is never one of them: a film may
// be called "Opus" or "French".
fn title_end(name: &str) -> usize {
    let lead = name.len() - name.trim_start_matches([' ', '-']).len();
    let first = name[lead..].find(' ').map_or(name.len(), |at| lead + at);
    release_cut_index(&name[first..]).map_or(name.len(), |at| first + at)
}

// The title before a year, or after one that leads: "2018 - LaserGame - Indian
// Forest".
fn around(name: &str, year: Range<usize>) -> Option<String> {
    let before = finalize(&name[..year.start]);
    if !before.is_empty() {
        return Some(before);
    }
    Some(clean_episode_title(&name[year.end..])).filter(|title| !title.is_empty())
}

/// Clean an episode title (text after the marker). No year-cut episode names
/// can legitimately contain numbers but release junk is still stripped.
pub(super) fn clean_episode_title(raw: &str) -> String {
    let spaced = normalize_separators(raw);
    let end = release_cut_index(&spaced).unwrap_or(spaced.len());
    finalize(&spaced[..end])
}

fn normalize_separators(raw: &str) -> String {
    raw.replace(['.', '_', '[', ']', '{', '}', '(', ')'], " ")
}

fn finalize(s: &str) -> String {
    let words: Vec<&str> = s.split_whitespace().collect();
    words.join(" ").trim_matches(['-', ' ']).to_string()
}

#[cfg(test)]
mod tests;
