use super::TitleEdit;

const LABEL_MAX: usize = 12;
const UNSPACED_MAX: usize = 3;

impl TitleEdit {
    /// The fields a season has: its name and its summary (LIB-103).
    pub fn of_season(self) -> Self {
        Self {
            title: self.title,
            overview: self.overview,
            ..Self::default()
        }
    }
}

/// `name`, when it gives the season a name of its own: not when it is empty
/// or only numbers the season, as `Season 1`, `Saison 01`, `Staffel 2`,
/// `シーズン1` and `第 1 季` do, which a reader's own "Season 1" says in their
/// language (LIB-103).
pub fn season_name(name: Option<String>) -> Option<String> {
    name.filter(|name| !only_numbers(name.trim()))
}

fn only_numbers(name: &str) -> bool {
    let runs = name
        .split(|c: char| !c.is_numeric())
        .filter(|run| !run.is_empty())
        .count();
    let letters = name.chars().filter(|c| c.is_alphabetic()).count();
    let words = name
        .split_whitespace()
        .filter(|word| word.chars().any(char::is_alphabetic))
        .count();
    let short = letters <= LABEL_MAX && (words <= 1 || letters <= UNSPACED_MAX);
    name.is_empty() || (runs == 1 && short)
}

#[cfg(test)]
mod tests;
