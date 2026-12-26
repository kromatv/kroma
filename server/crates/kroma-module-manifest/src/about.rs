use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

const MAX_TEXT_CHARS: usize = 200;
const MAX_ADDRESS_LEN: usize = 2000;

/// Who made a module and where to read more about it, as its `module.json` or a
/// registry says. What is too long, or is not an https address where one is
/// due, reads as not said, so a client may open what is here.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct About {
    #[serde(
        default,
        deserialize_with = "text",
        skip_serializing_if = "Option::is_none"
    )]
    pub author: Option<String>,
    /// An SPDX expression, such as `AGPL-3.0-or-later`.
    #[serde(
        default,
        deserialize_with = "text",
        skip_serializing_if = "Option::is_none"
    )]
    pub license: Option<String>,
    /// Where the source code lives.
    #[serde(
        default,
        deserialize_with = "address",
        skip_serializing_if = "Option::is_none"
    )]
    pub repository: Option<String>,
    #[serde(
        default,
        deserialize_with = "address",
        skip_serializing_if = "Option::is_none"
    )]
    pub homepage: Option<String>,
    /// The shelf of the Store it goes on. A client that does not know the shelf
    /// puts the module with the ones that name none.
    #[serde(
        default,
        deserialize_with = "text",
        skip_serializing_if = "Option::is_none"
    )]
    pub category: Option<String>,
}

fn text<'de, D: Deserializer<'de>>(source: D) -> Result<Option<String>, D::Error> {
    let said = Value::deserialize(source)?;
    let text = said.as_str().map(str::trim).unwrap_or_default();
    let kept = !text.is_empty() && text.chars().count() <= MAX_TEXT_CHARS;
    Ok(kept.then(|| text.to_string()))
}

fn address<'de, D: Deserializer<'de>>(source: D) -> Result<Option<String>, D::Error> {
    let said = Value::deserialize(source)?;
    Ok(said
        .as_str()
        .filter(|url| is_web_address(url))
        .map(str::to_string))
}

fn is_web_address(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("https://") else {
        return false;
    };
    let host = rest.split('/').next().unwrap_or_default();
    url.len() <= MAX_ADDRESS_LEN
        && !host.is_empty()
        && !url.chars().any(|c| c.is_whitespace() || c.is_control())
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};

    use super::About;
    use crate::ModuleManifest;

    fn listed(said: Value) -> About {
        serde_json::from_value(said).unwrap()
    }

    #[test]
    fn a_manifest_says_who_made_the_module_and_where_its_source_is() {
        let said = json!({
            "id": "a.b", "name": "AB", "version": "1.0.0",
            "author": "Acme", "license": "MIT", "category": "library",
            "repository": "https://github.com/acme/notes", "homepage": "https://acme.test"
        });

        let manifest: ModuleManifest = serde_json::from_value(said.clone()).unwrap();
        let sent = serde_json::to_value(&manifest).unwrap();

        assert_eq!(manifest.about.author.as_deref(), Some("Acme"));
        for key in ["author", "license", "category", "repository", "homepage"] {
            assert_eq!(sent[key], said[key], "{key}");
        }
    }

    #[test]
    fn a_module_that_says_none_of_it_still_loads_and_sends_none_of_it() {
        let manifest = ModuleManifest::new("a.b", "AB", "1.0.0");

        let sent = serde_json::to_value(&manifest).unwrap();

        assert_eq!(manifest.about, About::default());
        assert!(sent.get("author").is_none());
        assert!(sent.get("repository").is_none());
    }

    #[test]
    fn an_address_a_browser_should_not_open_reads_as_not_said() {
        for address in [
            "javascript:alert(1)",
            "http://acme.test",
            "https://",
            "https:///path",
            "https://acme.test/a b",
            "https://acme.test/\n",
            &format!("https://acme.test/{}", "x".repeat(2000)),
        ] {
            let about = listed(json!({ "repository": address, "homepage": address }));

            assert_eq!(about, About::default(), "{address}");
        }
    }

    #[test]
    fn a_text_that_is_blank_too_long_or_no_text_reads_as_not_said() {
        let about = listed(json!({ "author": "  ", "license": 7, "category": "x".repeat(201) }));

        assert_eq!(about, About::default());
        assert_eq!(
            listed(json!({ "author": " Acme " })).author.as_deref(),
            Some("Acme")
        );
        assert_eq!(
            listed(json!({ "author": "é".repeat(200) })).author,
            Some("é".repeat(200))
        );
    }
}
