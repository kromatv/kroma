use super::catalog::{Feature, Title, person_key};
use super::{Taste, genre};

/// What of a title speaks most to a viewer's taste, by the name people know it
/// by.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Appeal<'a> {
    With(&'a str),
    From(&'a str),
    /// One of the provider's genres, by the slug its `genre.*` copy is keyed on.
    Genre(&'static str),
    NamedGenre(&'a str),
}

impl Taste {
    /// Why `title` is one for this viewer. `None` when it does not fit their
    /// taste, or fits it by something no one would put into words.
    pub fn appeal<'a>(&self, title: &'a Title) -> Option<Appeal<'a>> {
        if self.affinity(title) <= 0.0 {
            return None;
        }
        match self.strongest(title)? {
            Feature::Genre(id) => genre::slug(*id).map(Appeal::Genre),
            Feature::NamedGenre(key) => {
                spelled(&title.facts.genre_names, key).map(Appeal::NamedGenre)
            }
            Feature::Cast(key) => spelled(&title.facts.cast, key).map(Appeal::With),
            Feature::Director(key) => spelled(&title.facts.directors, key).map(Appeal::From),
            _ => None,
        }
    }
}

/// The spelling a title carries for the person or the genre a feature keys.
pub fn spelled<'n>(names: &'n [String], key: &str) -> Option<&'n str> {
    names
        .iter()
        .find(|name| person_key(name) == key)
        .map(String::as_str)
}

#[cfg(test)]
mod tests;
