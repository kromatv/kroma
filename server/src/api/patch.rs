//! Reading the body of a `PATCH`, where a field that is absent and a field that
//! is `null` ask for different things.

use serde::{Deserialize, Deserializer};

/// `Some` for a field the body names, `null` included. With `#[serde(default)]`
/// a field it does not name stays `None`.
pub(crate) fn present<'de, T, D>(de: D) -> Result<Option<T>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    T::deserialize(de).map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    struct Body {
        #[serde(default, deserialize_with = "present")]
        name: Option<Option<String>>,
    }

    fn named(json: &str) -> Option<Option<String>> {
        serde_json::from_str::<Body>(json).unwrap().name
    }

    #[test]
    fn an_absent_field_is_not_a_null_one() {
        assert_eq!(named("{}"), None);
        assert_eq!(named(r#"{"name":null}"#), Some(None));
        assert_eq!(named(r#"{"name":"Ana"}"#), Some(Some("Ana".to_string())));
    }
}
