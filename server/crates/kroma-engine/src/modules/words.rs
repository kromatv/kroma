//! A module's own messages, from the catalogs its bundle ships.

use std::path::Path;

use kroma_i18n::I18n;

const MAX_CATALOG_BYTES: u64 = 256 * 1024;
const FALLBACK_LOCALE: &str = "en";

/// A module's own messages, read from the `<code>.json` catalogs in its bundle's
/// `locales/`.
pub struct ModuleWords(Option<I18n>);

fn catalog(path: &Path) -> Option<(String, String)> {
    if path.extension()? != "json" || std::fs::metadata(path).ok()?.len() > MAX_CATALOG_BYTES {
        return None;
    }
    let code = path.file_stem()?.to_str()?.to_string();
    Some((code, std::fs::read_to_string(path).ok()?))
}

impl ModuleWords {
    /// Reads the catalogs in `dir`. A missing directory, or catalogs that do not
    /// load, leave every key as itself.
    pub fn read(dir: &Path) -> Self {
        let catalogs: Vec<(String, String)> = std::fs::read_dir(dir)
            .into_iter()
            .flatten()
            .filter_map(|entry| catalog(&entry.ok()?.path()))
            .collect();
        let pairs: Vec<(&str, &str)> = catalogs
            .iter()
            .map(|(code, json)| (code.as_str(), json.as_str()))
            .collect();
        let built = (!pairs.is_empty())
            .then(|| kroma_i18n::from_catalogs(FALLBACK_LOCALE, &pairs).ok())
            .flatten();
        Self(built)
    }

    /// `key` in `locale`, else in English, else the key itself.
    pub fn t(&self, locale: &str, key: &str) -> String {
        match &self.0 {
            Some(words) => words.t(locale, key, &[]),
            None => key.to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shipping(catalogs: &[(&str, &str)]) -> kroma_testing::TempDir {
        let dir = kroma_testing::temp_dir("module-words");
        for (code, json) in catalogs {
            std::fs::write(dir.path().join(format!("{code}.json")), json).unwrap();
        }
        dir
    }

    #[test]
    fn a_key_reads_in_the_asked_language_then_in_english_then_as_itself() {
        let dir = shipping(&[
            (
                "en",
                r#"{ "config.limit": "Notes per title", "config.mode": "Mode" }"#,
            ),
            ("fr", r#"{ "config.limit": "Notes par titre" }"#),
        ]);

        let words = ModuleWords::read(dir.path());

        assert_eq!(words.t("fr", "config.limit"), "Notes par titre");
        assert_eq!(words.t("fr", "config.mode"), "Mode");
        assert_eq!(words.t("fr", "config.unknown"), "config.unknown");
    }

    #[test]
    fn a_catalog_too_large_to_be_one_and_a_file_that_is_none_are_left_out() {
        let too_large = format!(r#"{{ "config.limit": "{}" }}"#, "x".repeat(256 * 1024));
        let dir = shipping(&[("en", r#"{ "config.limit": "Limit" }"#), ("fr", &too_large)]);
        std::fs::write(dir.path().join("README.md"), "How to translate").unwrap();

        let words = ModuleWords::read(dir.path());

        assert_eq!(words.t("fr", "config.limit"), "Limit");
    }

    #[test]
    fn a_module_that_ships_no_catalog_reads_every_key_as_itself() {
        let dir = kroma_testing::temp_dir("module-words-none");

        let words = ModuleWords::read(&dir.path().join("locales"));

        assert_eq!(words.t("en", "config.limit"), "config.limit");
    }
}
