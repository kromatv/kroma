//! Library types: a scanned library root and its derived classification.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LibraryKind {
    Movies,
    Shows,
    Mixed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Library {
    pub id: String,
    pub name: String,
    pub kind: LibraryKind,
    pub path: String,
    #[serde(rename = "itemCount")]
    pub item_count: usize,
}

/// The languages a library's titles are read in, whoever reads them: `language`
/// first, then `second_language` for a text the first one lacks. A library with
/// no `language` is read in each reader's own.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LibraryLanguages {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub language: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub second_language: Option<String>,
}

impl LibraryLanguages {
    /// These languages, less a second one that follows no first or repeats it.
    pub fn tidied(self) -> Self {
        let first = self.language;
        let second = self
            .second_language
            .filter(|second| first.is_some() && first.as_ref() != Some(second));
        Self {
            language: first,
            second_language: second,
        }
    }

    /// The languages in the order they are read, none when the reader's own is.
    pub fn in_order(&self) -> Vec<&str> {
        match &self.language {
            None => Vec::new(),
            Some(first) => [Some(first), self.second_language.as_ref()]
                .into_iter()
                .flatten()
                .map(String::as_str)
                .collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn languages(first: Option<&str>, second: Option<&str>) -> LibraryLanguages {
        LibraryLanguages {
            language: first.map(str::to_owned),
            second_language: second.map(str::to_owned),
        }
    }

    #[test]
    fn a_library_is_read_in_its_first_language_then_its_second() {
        assert_eq!(languages(Some("ja"), Some("fr")).in_order(), ["ja", "fr"]);
        assert_eq!(languages(Some("ja"), None).in_order(), ["ja"]);
        assert!(languages(None, None).in_order().is_empty());
    }

    #[test]
    fn a_second_language_alone_leaves_the_reader_their_own() {
        assert!(languages(None, Some("fr")).in_order().is_empty());
    }

    #[test]
    fn a_second_language_that_adds_nothing_is_dropped() {
        assert_eq!(languages(None, Some("fr")).tidied(), languages(None, None));
        assert_eq!(
            languages(Some("fr"), Some("fr")).tidied(),
            languages(Some("fr"), None)
        );
        assert_eq!(
            languages(Some("ja"), Some("fr")).tidied(),
            languages(Some("ja"), Some("fr"))
        );
    }
}
